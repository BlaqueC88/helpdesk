import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { createCookie, redirect } from "react-router";
import { z } from "zod";

import { pool, tx } from "./db";
import { env } from "./env";
import type { MemberRole } from "./permissions";

const sessionCookie = createCookie("helpdesk_session", {
  httpOnly: true,
  sameSite: "lax",
  secure: env.nodeEnv === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
  secrets: [env.sessionSecret],
});

const ROUNDS = Number(process.env.BCRYPT_ROUNDS ?? 12);
export const hashPassword = (password: string) => bcrypt.hash(password, ROUNDS);
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const signUpSchema = z.object({
  workspace: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(100),
  email,
  password: z.string().min(10).max(72),
});
const signInSchema = z.object({ email, password: z.string().min(1).max(72) });

type Result = { ok: true; cookie: string } | { ok: false; error: string };

export type Member = {
  userId: string;
  name: string;
  email: string;
  tenantId: string;
  tenantName: string;
  role: MemberRole;
  brandColor: string | null;
};

let dummy: string | undefined;
const dummyHash = async () => (dummy ??= await bcrypt.hash("not-a-real-password", ROUNDS));

const slugify = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "workspace";

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");

  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')",
    [sha256(token), userId]
  );

  return sessionCookie.serialize(token);
}

export async function signUp(input: unknown): Promise<Result> {
  const parsed = signUpSchema.safeParse(input);

  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "form");
    return { ok: false, error: field === "password" ? "Password must be 10 to 72 characters." : `Please check the ${field} field.` };
  }

  const { workspace, name, email, password } = parsed.data;
  const taken = { ok: false, error: "An account with that email already exists." } as const;

  if ((await pool.query("SELECT 1 FROM users WHERE LOWER(email) = $1", [email])).rowCount) return taken;

  const passwordHash = await bcrypt.hash(password, ROUNDS);
  const slug = `${slugify(workspace)}-${randomBytes(3).toString("hex")}`;

  try {
    const userId = await tx(async (client) => {
      const user = await client.query("INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id", [email, name, passwordHash]);
      const tenant = await client.query("INSERT INTO tenants (slug, name) VALUES ($1, $2) RETURNING id", [slug, workspace]);
      const tenantId = tenant.rows[0].id;

      await client.query("INSERT INTO memberships (tenant_id, user_id, role) VALUES ($1, $2, 'workspace_admin')", [tenantId, user.rows[0].id]);
      await client.query("INSERT INTO subscriptions (tenant_id, plan_id, status, billing_interval, trial_ends_at) VALUES ($1, 'trial', 'trialing', 'month', NOW() + INTERVAL '14 days')", [tenantId]);
      await client.query("INSERT INTO tenant_counters (tenant_id) VALUES ($1)", [tenantId]);

      return user.rows[0].id as string;
    });

    return { ok: true, cookie: await createSession(userId) };
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return taken;
    throw error;
  }
}

export async function signIn(input: unknown): Promise<Result> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter your email and password." };

  const { rows } = await pool.query("SELECT id, password_hash FROM users WHERE LOWER(email) = $1", [parsed.data.email]);
  const user = rows[0];

  // Compare even when the user does not exist, so timing does not reveal which emails are registered.
  const valid = await bcrypt.compare(parsed.data.password, user?.password_hash ?? (await dummyHash()));

  if (!user || !valid) return { ok: false, error: "Invalid email or password." };

  return { ok: true, cookie: await createSession(user.id) };
}

export async function signOut(request: Request): Promise<string> {
  const token = await sessionCookie.parse(request.headers.get("Cookie"));

  if (typeof token === "string") await pool.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);

  return sessionCookie.serialize("", { maxAge: 0 });
}

// Milestone 2 uses the user's earliest workspace. Switching workspaces comes later.
export async function getMember(request: Request): Promise<Member | null> {
  const token = await sessionCookie.parse(request.headers.get("Cookie"));
  if (typeof token !== "string") return null;

  const { rows } = await pool.query(
    `SELECT u.id AS user_id, u.name, u.email, t.id AS tenant_id, t.name AS tenant_name, t.settings->>'brandColor' AS brand_color, m.role
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN memberships m ON m.user_id = u.id
     JOIN tenants t ON t.id = m.tenant_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()
     ORDER BY m.joined_at
     LIMIT 1`,
    [sha256(token)]
  );

  const row = rows[0];
  if (!row) return null;

  return { userId: row.user_id, name: row.name, email: row.email, tenantId: row.tenant_id, tenantName: row.tenant_name, role: row.role, brandColor: row.brand_color ?? null };
}

export async function requireMember(request: Request): Promise<Member> {
  const member = await getMember(request);
  if (!member) throw redirect("/auth/signin");
  return member;
}
