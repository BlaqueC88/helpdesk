import { randomBytes } from "node:crypto";
import { z } from "zod";

import { createSession, hashPassword, sha256, type Member } from "./auth";
import { pool, tx } from "./db";
import { getEntitlement } from "./entitlements";
import { requireCan, staffRoles } from "./permissions";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

const roles = ["workspace_admin", "support_manager", "support_agent", "requester"] as const;
const inviteSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)), role: z.enum(roles) });
const acceptSchema = z.object({ name: z.string().trim().min(2).max(100), password: z.string().min(10).max(72) });

// Members and invitations are filtered by tenant_id in every query (no row-level security here,
// because accepting an invitation happens before a workspace is known).
export async function listMembers(member: Member) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, m.role, m.joined_at
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = $1 ORDER BY m.joined_at`,
    [member.tenantId]
  );
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, email: r.email as string, role: r.role as string, joinedAt: r.joined_at as Date }));
}

export async function listInvitations(member: Member) {
  const { rows } = await pool.query(
    `SELECT id, email, role, expires_at FROM invitations
     WHERE tenant_id = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
     ORDER BY created_at DESC`,
    [member.tenantId]
  );
  return rows.map((r) => ({ id: r.id as string, email: r.email as string, role: r.role as string, expiresAt: r.expires_at as Date }));
}

export async function createInvitation(member: Member, input: unknown): Promise<{ ok: true; path: string } | Fail> {
  requireCan(member.role, "members.manage");

  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return fail("Enter a valid email and choose a role.");
  const { email, role } = parsed.data;

  if ((await pool.query("SELECT 1 FROM users WHERE LOWER(email) = $1", [email])).rowCount) {
    return fail("That email already has an account. Inviting existing accounts comes later.");
  }

  if (staffRoles.includes(role)) {
    const limit = Number(await getEntitlement(member.tenantId, "max_agents"));
    const used = (
      await pool.query(
        `SELECT (SELECT COUNT(*) FROM memberships WHERE tenant_id = $1 AND role = ANY($2))::int
              + (SELECT COUNT(*) FROM invitations WHERE tenant_id = $1 AND role = ANY($2) AND LOWER(email) <> $3
                   AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW())::int AS n`,
        [member.tenantId, staffRoles, email]
      )
    ).rows[0].n as number;

    if (Number.isFinite(limit) && used >= limit) return fail(`Your plan allows up to ${limit} agents and managers.`);
  }

  // The link is shown once. Only a hash of the token is stored.
  const token = randomBytes(24).toString("base64url");

  await tx(async (c) => {
    await c.query(
      "UPDATE invitations SET revoked_at = NOW() WHERE tenant_id = $1 AND LOWER(email) = $2 AND accepted_at IS NULL AND revoked_at IS NULL",
      [member.tenantId, email]
    );
    await c.query(
      "INSERT INTO invitations (tenant_id, email, role, token_hash, expires_at) VALUES ($1, $2, $3, $4, NOW() + INTERVAL '7 days')",
      [member.tenantId, email, role, sha256(token)]
    );
  });

  return { ok: true, path: `/invite/${token}` };
}

export async function revokeInvitation(member: Member, id: unknown): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "members.manage");

  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Invitation not found.");

  await pool.query("UPDATE invitations SET revoked_at = NOW() WHERE tenant_id = $1 AND id = $2 AND accepted_at IS NULL", [member.tenantId, parsed.data]);
  return { ok: true };
}

export async function changeRole(member: Member, userId: unknown, role: unknown): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "members.manage");

  const id = z.uuid().safeParse(userId);
  const next = z.enum(roles).safeParse(role);
  if (!id.success || !next.success) return fail("Choose a valid member and role.");

  return tx(async (c) => {
    const current = (await c.query("SELECT role FROM memberships WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE", [member.tenantId, id.data])).rows[0];
    if (!current) return fail("Member not found.");

    if (current.role === "workspace_admin" && next.data !== "workspace_admin") {
      const admins = (await c.query("SELECT COUNT(*)::int AS n FROM memberships WHERE tenant_id = $1 AND role = 'workspace_admin'", [member.tenantId])).rows[0].n as number;
      if (admins <= 1) return fail("A workspace needs at least one admin.");
    }

    await c.query("UPDATE memberships SET role = $3 WHERE tenant_id = $1 AND user_id = $2", [member.tenantId, id.data, next.data]);
    return { ok: true as const };
  });
}

export async function getInvitation(token: string) {
  const { rows } = await pool.query(
    `SELECT i.email, i.role, t.name AS tenant_name
     FROM invitations i JOIN tenants t ON t.id = i.tenant_id
     WHERE i.token_hash = $1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > NOW()`,
    [sha256(token)]
  );

  return rows[0] ? { email: rows[0].email as string, role: rows[0].role as string, tenantName: rows[0].tenant_name as string } : null;
}

export async function acceptInvitation(token: string, input: unknown): Promise<{ ok: true; cookie: string } | Fail> {
  const parsed = acceptSchema.safeParse(input);
  if (!parsed.success) return fail("Enter your name and a password of 10 to 72 characters.");

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const userId = await tx(async (c) => {
      const inv = (
        await c.query(
          `SELECT tenant_id, id, email, role FROM invitations
           WHERE token_hash = $1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > NOW() FOR UPDATE`,
          [sha256(token)]
        )
      ).rows[0];
      if (!inv) return null;

      const user = await c.query("INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id", [inv.email, parsed.data.name, passwordHash]);
      await c.query("INSERT INTO memberships (tenant_id, user_id, role) VALUES ($1, $2, $3)", [inv.tenant_id, user.rows[0].id, inv.role]);
      await c.query("UPDATE invitations SET accepted_at = NOW() WHERE tenant_id = $1 AND id = $2", [inv.tenant_id, inv.id]);

      return user.rows[0].id as string;
    });

    if (!userId) return fail("This invitation is no longer valid.");

    return { ok: true, cookie: await createSession(userId) };
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return fail("That email already has an account.");
    throw error;
  }
}
