import { z } from "zod";

import type { Priority, Status } from "../lib/data";
import type { Member } from "./auth";
import { pool, withTenant } from "./db";
import { requireCan } from "./permissions";

// Every function here runs through withTenant(), so the database's row-level security
// applies. The explicit tenant_id in each query is a second, independent guard.

const ctxOf = (m: Member) => ({ tenantId: m.tenantId, userId: m.userId, role: m.role });
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");
const staffRoles = ["workspace_admin", "support_manager", "support_agent"];

const statuses = ["open", "pending", "resolved", "closed"] as const;
const priorities = ["urgent", "high", "normal", "low"] as const;

const newTicketSchema = z.object({
  category: z.string().catch(""),
  subject: z.string().trim().min(3).max(150),
  description: z.string().trim().min(5).max(5000),
  priority: z.enum(priorities).catch("normal"),
});
const updateSchema = z.object({ status: z.enum(statuses), priority: z.enum(priorities) });
const bodySchema = z.string().trim().min(1).max(5000);

type Fail = { ok: false; error: string };

export async function listTickets(member: Member, filter: { status: string; q: string }) {
  const status = (statuses as readonly string[]).includes(filter.status) ? filter.status : null;
  const q = filter.q.trim().slice(0, 100);

  return withTenant(ctxOf(member), async (c) => {
    const { rows } = await c.query(
      `SELECT t.number, t.subject, t.status, t.priority, t.updated_at, r.name AS requester, a.name AS assignee,
              c.name AS category, tm.name AS team
       FROM tickets t
       JOIN users r ON r.id = t.requester_id
       LEFT JOIN users a ON a.id = t.assignee_id
       LEFT JOIN categories c ON c.tenant_id = t.tenant_id AND c.id = t.category_id
       LEFT JOIN teams tm ON tm.tenant_id = t.tenant_id AND tm.id = t.team_id
       WHERE t.tenant_id = $1
         AND ($2::text IS NULL OR t.status = $2)
         AND ($3::text IS NULL OR t.subject ILIKE $3 OR t.number::text = $4)
       ORDER BY t.updated_at DESC
       LIMIT 100`,
      [member.tenantId, status, q ? `%${escapeLike(q)}%` : null, q]
    );

    return rows.map((r) => ({
      number: r.number as number,
      subject: r.subject as string,
      status: r.status as Status,
      priority: r.priority as Priority,
      requester: r.requester as string,
      assignee: (r.assignee as string | null) ?? null,
      category: (r.category as string | null) ?? null,
      team: staffRoles.includes(member.role) ? ((r.team as string | null) ?? null) : null,
      updatedAt: r.updated_at as Date,
    }));
  });
}

export async function getTicket(member: Member, number: number) {
  if (!Number.isInteger(number) || number < 1) return null;

  return withTenant(ctxOf(member), async (c) => {
    const t = (
      await c.query(
        `SELECT t.id, t.number, t.subject, t.description, t.status, t.priority, t.assignee_id, t.category_id, t.team_id,
                t.created_at, t.updated_at, r.name AS requester, a.name AS assignee, c.name AS category, tm.name AS team
         FROM tickets t
         JOIN users r ON r.id = t.requester_id
         LEFT JOIN users a ON a.id = t.assignee_id
         LEFT JOIN categories c ON c.tenant_id = t.tenant_id AND c.id = t.category_id
         LEFT JOIN teams tm ON tm.tenant_id = t.tenant_id AND tm.id = t.team_id
         WHERE t.tenant_id = $1 AND t.number = $2`,
        [member.tenantId, number]
      )
    ).rows[0];

    if (!t) return null;

    // Row-level security removes internal notes for requesters here.
    const messages = (
      await c.query(
        `SELECT m.kind, m.body, m.created_at, u.name AS author
         FROM ticket_messages m
         JOIN users u ON u.id = m.author_id
         WHERE m.tenant_id = $1 AND m.ticket_id = $2
         ORDER BY m.created_at, m.id`,
        [member.tenantId, t.id]
      )
    ).rows;

    return {
      ticket: {
        number: t.number as number,
        subject: t.subject as string,
        status: t.status as Status,
        priority: t.priority as Priority,
        requester: t.requester as string,
        assignee: (t.assignee as string | null) ?? null,
        assigneeId: (t.assignee_id as string | null) ?? null,
        categoryId: (t.category_id as string | null) ?? null,
        teamId: staffRoles.includes(member.role) ? ((t.team_id as string | null) ?? null) : null,
        category: (t.category as string | null) ?? null,
        team: staffRoles.includes(member.role) ? ((t.team as string | null) ?? null) : null,
        createdAt: t.created_at as Date,
        updatedAt: t.updated_at as Date,
      },
      conversation: [
        { author: t.requester as string, kind: "public" as const, at: t.created_at as Date, body: t.description as string },
        ...messages.map((m) => ({
          author: m.author as string,
          kind: m.kind as "public" | "internal",
          at: m.created_at as Date,
          body: m.body as string,
        })),
      ],
    };
  });
}

export async function createTicket(member: Member, input: unknown): Promise<{ ok: true; number: number } | Fail> {
  requireCan(member.role, "tickets.create");

  const parsed = newTicketSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Add a subject (3 characters or more) and a description (5 or more)." };

  // Only staff choose a priority. Requesters always start at normal.
  const priority = member.role === "requester" ? "normal" : parsed.data.priority;

  const number = await withTenant(ctxOf(member), async (c) => {
    let categoryId: string | null = null;
    let teamId: string | null = null;

    if (parsed.data.category) {
      const found = z.uuid().safeParse(parsed.data.category).success
        ? (await c.query("SELECT id, default_team_id FROM categories WHERE tenant_id = $1 AND id = $2", [member.tenantId, parsed.data.category])).rows[0]
        : undefined;
      if (!found) return null;
      categoryId = found.id as string;
      teamId = (found.default_team_id as string | null) ?? null;
    }

    const next = await c.query(
      "UPDATE tenant_counters SET next_ticket_number = next_ticket_number + 1 WHERE tenant_id = $1 RETURNING next_ticket_number - 1 AS number",
      [member.tenantId]
    );
    await c.query(
      "INSERT INTO tickets (tenant_id, number, subject, description, priority, requester_id, category_id, team_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [member.tenantId, next.rows[0].number, parsed.data.subject, parsed.data.description, priority, member.userId, categoryId, teamId]
    );

    return next.rows[0].number as number;
  });

  if (number === null) return { ok: false, error: "Choose a category from this workspace." };

  return { ok: true, number };
}

export async function addMessage(member: Member, number: number, kind: "public" | "internal", body: unknown): Promise<{ ok: true } | Fail> {
  if (kind === "internal") requireCan(member.role, "notes.create");

  const text = bodySchema.safeParse(body);
  if (!text.success) return { ok: false, error: "Write something first (up to 5000 characters)." };

  return withTenant(ctxOf(member), async (c) => {
    const ticket = (await c.query("SELECT id FROM tickets WHERE tenant_id = $1 AND number = $2", [member.tenantId, number])).rows[0];
    if (!ticket) return { ok: false as const, error: "Ticket not found." };

    await c.query(
      "INSERT INTO ticket_messages (tenant_id, ticket_id, author_id, kind, body) VALUES ($1, $2, $3, $4, $5)",
      [member.tenantId, ticket.id, member.userId, kind, text.data]
    );

    const staffReply = kind === "public" && staffRoles.includes(member.role);
    await c.query(
      "UPDATE tickets SET updated_at = NOW(), first_response_at = CASE WHEN $3 THEN COALESCE(first_response_at, NOW()) ELSE first_response_at END WHERE tenant_id = $1 AND id = $2",
      [member.tenantId, ticket.id, staffReply]
    );

    return { ok: true as const };
  });
}

async function isStaff(tenantId: string, userId: string) {
  const { rowCount } = await pool.query(
    "SELECT 1 FROM memberships WHERE tenant_id = $1 AND user_id = $2 AND role = ANY($3)",
    [tenantId, userId, staffRoles]
  );
  return Boolean(rowCount);
}

export async function listAssignable(member: Member) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.tenant_id = $1 AND m.role = ANY($2) ORDER BY u.name`,
    [member.tenantId, staffRoles]
  );
  return rows.map((r) => ({ id: r.id as string, name: r.name as string }));
}

export async function updateTicket(
  member: Member,
  number: number,
  input: { status: unknown; priority: unknown; assignee?: unknown; category?: unknown; team?: unknown }
): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "tickets.update");

  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid status and priority." };

  let assigneeGiven = false;
  let assignee: string | null = null;

  if (typeof input.assignee === "string") {
    requireCan(member.role, "tickets.assign");
    assigneeGiven = true;

    if (input.assignee !== "") {
      const id = z.uuid().safeParse(input.assignee);
      if (!id.success || !(await isStaff(member.tenantId, id.data))) return { ok: false, error: "Choose a member of this workspace." };
      assignee = id.data;
    }
  }

  const pick = (value: unknown) => {
    if (typeof value !== "string") return { given: false, id: null as string | null, valid: true };
    if (value === "") return { given: true, id: null as string | null, valid: true };
    const id = z.uuid().safeParse(value);
    return { given: true, id: id.success ? id.data : null, valid: id.success };
  };
  const cat = pick(input.category);
  const team = pick(input.team);
  if (!cat.valid || !team.valid) return { ok: false, error: "Choose a category and team from this workspace." };

  try {
    const { rowCount } = await withTenant(ctxOf(member), (c) =>
      c.query(
        `UPDATE tickets SET
           status = $3::text,
           priority = $4::text,
           assignee_id = CASE WHEN $5::boolean THEN $6::uuid ELSE assignee_id END,
           category_id = CASE WHEN $7::boolean THEN $8::uuid ELSE category_id END,
           team_id = CASE WHEN $9::boolean THEN $10::uuid ELSE team_id END,
           resolved_at = CASE WHEN $3::text IN ('resolved', 'closed') THEN COALESCE(resolved_at, NOW()) ELSE NULL END,
           updated_at = NOW()
         WHERE tenant_id = $1 AND number = $2`,
        [member.tenantId, number, parsed.data.status, parsed.data.priority, assigneeGiven, assignee, cat.given, cat.id, team.given, team.id]
      )
    );

    return rowCount ? { ok: true } : { ok: false, error: "Ticket not found." };
  } catch (error) {
    // 23503 = foreign-key violation: the category or team belongs to another workspace or does not exist.
    if ((error as { code?: string }).code === "23503") return { ok: false, error: "Choose a category and team from this workspace." };
    throw error;
  }
}

export async function getDashboard(member: Member) {
  return withTenant(ctxOf(member), async (c) => {
    const id = [member.tenantId];
    const stats = (
      await c.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'open')::int AS open,
           COUNT(*) FILTER (WHERE status IN ('open', 'pending'))::int AS unresolved,
           COUNT(*) FILTER (WHERE status IN ('open', 'pending') AND priority IN ('urgent', 'high'))::int AS high_priority,
           COUNT(*) FILTER (WHERE status IN ('open', 'pending') AND assignee_id IS NULL)::int AS unassigned
         FROM tickets WHERE tenant_id = $1`,
        id
      )
    ).rows[0];

    const high = (
      await c.query(
        `SELECT t.number, t.subject, t.status, t.priority, a.name AS assignee
         FROM tickets t LEFT JOIN users a ON a.id = t.assignee_id
         WHERE t.tenant_id = $1 AND t.status IN ('open', 'pending') AND t.priority IN ('urgent', 'high')
         ORDER BY t.updated_at DESC LIMIT 8`,
        id
      )
    ).rows;

    const workload = (
      await c.query(
        `SELECT a.name, COUNT(*)::int AS count
         FROM tickets t JOIN users a ON a.id = t.assignee_id
         WHERE t.tenant_id = $1 AND t.status IN ('open', 'pending')
         GROUP BY a.id, a.name ORDER BY count DESC, a.name`,
        id
      )
    ).rows;

    const activity = (
      await c.query(
        `SELECT t.number, m.kind, m.created_at, u.name AS author
         FROM ticket_messages m
         JOIN tickets t ON t.tenant_id = m.tenant_id AND t.id = m.ticket_id
         JOIN users u ON u.id = m.author_id
         WHERE m.tenant_id = $1 ORDER BY m.created_at DESC LIMIT 6`,
        id
      )
    ).rows;

    return {
      stats: { open: stats.open as number, unresolved: stats.unresolved as number, highPriority: stats.high_priority as number, unassigned: stats.unassigned as number },
      high: high.map((r) => ({ number: r.number as number, subject: r.subject as string, status: r.status as Status, priority: r.priority as Priority, assignee: (r.assignee as string | null) ?? null })),
      workload: workload.map((r) => ({ name: r.name as string, count: r.count as number })),
      activity: activity.map((r) => ({ number: r.number as number, kind: r.kind as string, at: r.created_at as Date, author: r.author as string })),
    };
  });
}
