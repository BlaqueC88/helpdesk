import { priorities } from "../lib/data";
import { slaTargets } from "../lib/sla";
import type { Member } from "./auth";
import { withTenant } from "./db";

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
const MINUTES = (a: string, b: string) => `EXTRACT(EPOCH FROM (${a} - ${b})) / 60`;

// Everything covers the last 30 days. Targets come from lib/sla.ts (wall-clock time, no business hours yet).
export async function getReport(member: Member) {
  return withTenant({ tenantId: member.tenantId, userId: member.userId, role: member.role }, async (c) => {
    const id = [member.tenantId];
    const recent = "tenant_id = $1 AND created_at >= NOW() - INTERVAL '30 days'";

    const s = (
      await c.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE resolved_at IS NOT NULL)::int AS resolved,
                AVG(${MINUTES("first_response_at", "created_at")})::float8 AS avg_fr,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY (${MINUTES("first_response_at", "created_at")})::float8) FILTER (WHERE first_response_at IS NOT NULL) AS med_fr,
                AVG(${MINUTES("resolved_at", "created_at")})::float8 AS avg_res,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY (${MINUTES("resolved_at", "created_at")})::float8) FILTER (WHERE resolved_at IS NOT NULL) AS med_res
         FROM tickets WHERE ${recent}`,
        id
      )
    ).rows[0];

    const perDay = new Map(
      (
        await c.query(`SELECT to_char(created_at, 'YYYY-MM-DD') AS day, COUNT(*)::int AS n FROM tickets WHERE ${recent} GROUP BY 1`, id)
      ).rows.map((r) => [r.day as string, r.n as number])
    );
    const volume = Array.from({ length: 30 }, (_, i) => {
      const day = new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10);
      return { day, count: perDay.get(day) ?? 0 };
    });

    const names = Object.keys(slaTargets);
    const frs = priorities.map((p) => slaTargets[p].firstResponseMin);
    const resolutions = priorities.map((p) => slaTargets[p].resolutionMin);
    const sla = (
      await c.query(
        `SELECT
           COUNT(*) FILTER (WHERE t.first_response_at IS NOT NULL AND t.first_response_at - t.created_at <= make_interval(mins => x.fr))::int AS fr_met,
           COUNT(*) FILTER (WHERE (t.first_response_at IS NOT NULL AND t.first_response_at - t.created_at > make_interval(mins => x.fr))
                               OR (t.first_response_at IS NULL AND NOW() - t.created_at > make_interval(mins => x.fr)))::int AS fr_breached,
           COUNT(*) FILTER (WHERE t.resolved_at IS NOT NULL AND t.resolved_at - t.created_at <= make_interval(mins => x.res))::int AS res_met,
           COUNT(*) FILTER (WHERE (t.resolved_at IS NOT NULL AND t.resolved_at - t.created_at > make_interval(mins => x.res))
                               OR (t.resolved_at IS NULL AND NOW() - t.created_at > make_interval(mins => x.res)))::int AS res_breached
         FROM tickets t
         JOIN unnest($2::text[], $3::int[], $4::int[]) AS x(priority, fr, res) ON x.priority = t.priority
         WHERE t.tenant_id = $1 AND t.created_at >= NOW() - INTERVAL '30 days'`,
        [member.tenantId, priorities, frs, resolutions]
      )
    ).rows[0];

    const workload = (
      await c.query(
        `SELECT a.name,
                COUNT(*) FILTER (WHERE t.status IN ('open', 'pending'))::int AS open,
                COUNT(*) FILTER (WHERE t.resolved_at >= NOW() - INTERVAL '30 days')::int AS resolved
         FROM tickets t JOIN users a ON a.id = t.assignee_id
         WHERE t.tenant_id = $1 GROUP BY a.id, a.name ORDER BY open DESC, a.name`,
        id
      )
    ).rows.map((r) => ({ name: r.name as string, open: r.open as number, resolved: r.resolved as number }));

    const byPriority = new Map((await c.query(`SELECT priority, COUNT(*)::int AS n FROM tickets WHERE ${recent} GROUP BY priority`, id)).rows.map((r) => [r.priority as string, r.n as number]));

    return {
      total: s.total as number,
      resolved: s.resolved as number,
      avgFirstResponse: num(s.avg_fr),
      medianFirstResponse: num(s.med_fr),
      avgResolution: num(s.avg_res),
      medianResolution: num(s.med_res),
      volume,
      sla: { frMet: sla.fr_met as number, frBreached: sla.fr_breached as number, resMet: sla.res_met as number, resBreached: sla.res_breached as number },
      workload,
      priorityCounts: priorities.map((p) => ({ priority: p, count: byPriority.get(p) ?? 0, target: slaTargets[p] })),
      targetNames: names,
    };
  });
}
