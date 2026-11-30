import { z } from "zod";

import { brandColors } from "../lib/data";
import type { Member } from "./auth";
import { pool, withTenant } from "./db";
import { getEntitlement } from "./entitlements";
import { can, requireCan, staffRoles } from "./permissions";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const ctxOf = (m: Member) => ({ tenantId: m.tenantId, userId: m.userId, role: m.role });
const code = (error: unknown) => (error as { code?: string }).code;

const nameSchema = z.string().trim().min(2).max(60);
const colorSchema = z.enum(brandColors.map((c) => c.value) as [string, ...string[]]);

// Categories are visible to everyone in the workspace (requesters pick one). Team names are staff-only.
export async function getTicketOptions(member: Member) {
  return withTenant(ctxOf(member), async (c) => {
    const categories = (await c.query("SELECT id, name, default_team_id FROM categories WHERE tenant_id = $1 ORDER BY name", [member.tenantId])).rows.map((r) => ({
      id: r.id as string,
      name: r.name as string,
      defaultTeamId: (r.default_team_id as string | null) ?? null,
    }));
    const teams = can(member.role, "tickets.update")
      ? (await c.query("SELECT id, name FROM teams WHERE tenant_id = $1 ORDER BY name", [member.tenantId])).rows.map((r) => ({ id: r.id as string, name: r.name as string }))
      : [];

    return { categories, teams };
  });
}

export async function listTeams(member: Member) {
  return withTenant(ctxOf(member), async (c) =>
    (await c.query("SELECT id, name FROM teams WHERE tenant_id = $1 ORDER BY name", [member.tenantId])).rows.map((r) => ({ id: r.id as string, name: r.name as string }))
  );
}

export async function createTeam(member: Member, name: unknown): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "teams.manage");

  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return fail("Team names need 2 to 60 characters.");

  try {
    await withTenant(ctxOf(member), (c) => c.query("INSERT INTO teams (tenant_id, name) VALUES ($1, $2)", [member.tenantId, parsed.data]));
    return { ok: true };
  } catch (error) {
    if (code(error) === "23505") return fail("A team with that name already exists.");
    throw error;
  }
}

export async function deleteTeam(member: Member, id: unknown): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "teams.manage");

  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Team not found.");

  try {
    await withTenant(ctxOf(member), (c) => c.query("DELETE FROM teams WHERE tenant_id = $1 AND id = $2", [member.tenantId, parsed.data]));
    return { ok: true };
  } catch (error) {
    if (code(error) === "23503") return fail("This team is still used by tickets or categories. Reassign them first.");
    throw error;
  }
}

export async function listCategories(member: Member) {
  return withTenant(ctxOf(member), async (c) =>
    (await c.query(
      `SELECT c.id, c.name, t.name AS team
       FROM categories c LEFT JOIN teams t ON t.tenant_id = c.tenant_id AND t.id = c.default_team_id
       WHERE c.tenant_id = $1 ORDER BY c.name`,
      [member.tenantId]
    )).rows.map((r) => ({ id: r.id as string, name: r.name as string, team: (r.team as string | null) ?? null }))
  );
}

export async function createCategory(member: Member, name: unknown, defaultTeam: unknown): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "categories.manage");

  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return fail("Category names need 2 to 60 characters.");

  const team = typeof defaultTeam === "string" && defaultTeam !== "" ? z.uuid().safeParse(defaultTeam) : null;
  if (team && !team.success) return fail("Choose a team from this workspace.");

  try {
    await withTenant(ctxOf(member), (c) =>
      c.query("INSERT INTO categories (tenant_id, name, default_team_id) VALUES ($1, $2, $3)", [member.tenantId, parsed.data, team?.success ? team.data : null])
    );
    return { ok: true };
  } catch (error) {
    if (code(error) === "23505") return fail("A category with that name already exists.");
    if (code(error) === "23503") return fail("Choose a team from this workspace.");
    throw error;
  }
}

export async function deleteCategory(member: Member, id: unknown): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "categories.manage");

  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return fail("Category not found.");

  try {
    await withTenant(ctxOf(member), (c) => c.query("DELETE FROM categories WHERE tenant_id = $1 AND id = $2", [member.tenantId, parsed.data]));
    return { ok: true };
  } catch (error) {
    if (code(error) === "23503") return fail("This category is still used by tickets. Reassign them first.");
    throw error;
  }
}

export async function getWorkspace(member: Member) {
  const t = (
    await pool.query(
      `SELECT t.name, t.settings->>'brandColor' AS brand_color, s.status, s.trial_ends_at, p.name AS plan
       FROM tenants t
       LEFT JOIN subscriptions s ON s.tenant_id = t.id
       LEFT JOIN plans p ON p.id = s.plan_id
       WHERE t.id = $1`,
      [member.tenantId]
    )
  ).rows[0];

  const agents = (await pool.query("SELECT COUNT(*)::int AS n FROM memberships WHERE tenant_id = $1 AND role = ANY($2)", [member.tenantId, staffRoles])).rows[0].n as number;
  const used = (
    await pool.query(
      "SELECT COALESCE(SUM(count), 0)::int AS n FROM usage_counters WHERE tenant_id = $1 AND key = 'ai_suggestions' AND period = date_trunc('month', NOW())::date",
      [member.tenantId]
    )
  ).rows[0].n as number;

  return {
    name: t.name as string,
    brandColor: (t.brand_color as string | null) ?? brandColors[0].value,
    plan: (t.plan as string | null) ?? "None",
    status: (t.status as string | null) ?? "none",
    trialEndsAt: (t.trial_ends_at as Date | null) ?? null,
    agents: { used: agents, limit: Number(await getEntitlement(member.tenantId, "max_agents")) || 0 },
    ai: { used, limit: Number(await getEntitlement(member.tenantId, "ai_suggestions_per_month")) || 0 },
  };
}

export async function updateWorkspace(member: Member, input: { name: unknown; brandColor: unknown }): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "settings.manage");

  const name = nameSchema.safeParse(input.name);
  const color = colorSchema.safeParse(input.brandColor);
  if (!name.success || !color.success) return fail("Enter a workspace name (2 to 60 characters) and choose one of the colours.");

  await pool.query(
    "UPDATE tenants SET name = $2, settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{brandColor}', to_jsonb($3::text)) WHERE id = $1",
    [member.tenantId, name.data, color.data]
  );

  return { ok: true };
}
