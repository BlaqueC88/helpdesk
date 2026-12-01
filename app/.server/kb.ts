import { z } from "zod";

import type { Member } from "./auth";
import { withTenant } from "./db";
import { requireCan } from "./permissions";

type Fail = { ok: false; error: string };

const ctxOf = (m: Member) => ({ tenantId: m.tenantId, userId: m.userId, role: m.role });
const articleSchema = z.object({
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(10).max(20000),
  published: z.boolean(),
});
const parse = (input: { title: unknown; body: unknown; published: unknown }) =>
  articleSchema.safeParse({ title: input.title, body: input.body, published: input.published === "on" });
const invalid = "Add a title (3 characters or more) and some text (10 or more).";

// Row-level security hides drafts from requesters. The text is shown as plain text, never as HTML.
const SNIPPET = "left(regexp_replace(body, '\\s+', ' ', 'g'), 160)";

export async function listArticles(member: Member, q: string) {
  const text = q.trim().slice(0, 100);

  return withTenant(ctxOf(member), async (c) => {
    const { rows } = text
      ? await c.query(
          `SELECT a.id, a.title, a.published, a.updated_at, ${SNIPPET.replace(/body/g, "a.body")} AS snippet
           FROM kb_articles a, websearch_to_tsquery('english', $2) query
           WHERE a.tenant_id = $1 AND a.search @@ query
           ORDER BY ts_rank(a.search, query) DESC, a.updated_at DESC LIMIT 30`,
          [member.tenantId, text]
        )
      : await c.query(
          `SELECT id, title, published, updated_at, ${SNIPPET} AS snippet
           FROM kb_articles WHERE tenant_id = $1 ORDER BY updated_at DESC LIMIT 100`,
          [member.tenantId]
        );

    return rows.map((r) => ({
      id: r.id as string,
      title: r.title as string,
      published: r.published as boolean,
      updatedAt: r.updated_at as Date,
      snippet: r.snippet as string,
    }));
  });
}

export async function suggestArticles(member: Member, q: string) {
  // Prefix matching, so "vpn conn" already finds "connecting". Only letters and digits reach the query.
  const terms = (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 6);
  if (terms.join("").length < 3) return [];

  const query = terms.map((term) => `${term}:*`).join(" & ");

  return withTenant(ctxOf(member), async (c) =>
    (
      await c.query(
        `SELECT a.id, a.title FROM kb_articles a, to_tsquery('english', $2) query
         WHERE a.tenant_id = $1 AND a.published AND a.search @@ query
         ORDER BY ts_rank(a.search, query) DESC LIMIT 3`,
        [member.tenantId, query]
      )
    ).rows.map((r) => ({ id: r.id as string, title: r.title as string }))
  );
}

export async function getArticle(member: Member, id: string) {
  if (!z.uuid().safeParse(id).success) return null;

  return withTenant(ctxOf(member), async (c) => {
    const r = (await c.query("SELECT id, title, body, published, updated_at FROM kb_articles WHERE tenant_id = $1 AND id = $2", [member.tenantId, id])).rows[0];
    return r ? { id: r.id as string, title: r.title as string, body: r.body as string, published: r.published as boolean, updatedAt: r.updated_at as Date } : null;
  });
}

export async function createArticle(member: Member, input: { title: unknown; body: unknown; published: unknown }): Promise<{ ok: true; id: string } | Fail> {
  requireCan(member.role, "kb.manage");

  const parsed = parse(input);
  if (!parsed.success) return { ok: false, error: invalid };

  const id = await withTenant(ctxOf(member), async (c) =>
    (
      await c.query(
        "INSERT INTO kb_articles (tenant_id, title, body, published, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        [member.tenantId, parsed.data.title, parsed.data.body, parsed.data.published, member.userId]
      )
    ).rows[0].id as string
  );

  return { ok: true, id };
}

export async function updateArticle(member: Member, id: string, input: { title: unknown; body: unknown; published: unknown }): Promise<{ ok: true } | Fail> {
  requireCan(member.role, "kb.manage");

  const parsed = parse(input);
  if (!parsed.success || !z.uuid().safeParse(id).success) return { ok: false, error: invalid };

  const { rowCount } = await withTenant(ctxOf(member), (c) =>
    c.query(
      "UPDATE kb_articles SET title = $3, body = $4, published = $5, updated_at = NOW() WHERE tenant_id = $1 AND id = $2",
      [member.tenantId, id, parsed.data.title, parsed.data.body, parsed.data.published]
    )
  );

  return rowCount ? { ok: true } : { ok: false, error: "Article not found." };
}

export async function deleteArticle(member: Member, id: string): Promise<{ ok: true }> {
  requireCan(member.role, "kb.manage");

  if (z.uuid().safeParse(id).success) {
    await withTenant(ctxOf(member), (c) => c.query("DELETE FROM kb_articles WHERE tenant_id = $1 AND id = $2", [member.tenantId, id]));
  }

  return { ok: true };
}
