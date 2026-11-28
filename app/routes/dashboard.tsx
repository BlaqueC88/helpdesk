import { Link, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { getDashboard } from "../.server/tickets";
import { Panel, PriorityBadge, StatusBadge, when } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "tickets.view_all")) throw redirect("/tickets");

  return getDashboard(member);
}

export default function Dashboard() {
  const { stats, high, workload, activity } = useLoaderData<typeof loader>();
  const max = Math.max(1, ...workload.map((w) => w.count));
  const cards = [
    ["Open", stats.open],
    ["Unresolved", stats.unresolved],
    ["High priority", stats.highPriority],
    ["Unassigned", stats.unassigned],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <Link to="/tickets/new" className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white">New ticket</Link>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4">
            <dt className="text-sm text-slate-700">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel title="High-priority tickets that are still unresolved">
            {high.length === 0 ? (
              <p className="p-4 text-sm text-slate-700">Nothing urgent right now.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {high.map((t) => (
                  <li key={t.number} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                    <Link to={`/tickets/${t.number}`} className="font-medium text-brand hover:underline">#{t.number} {t.subject}</Link>
                    <PriorityBadge priority={t.priority} />
                    <StatusBadge status={t.status} />
                    <span className="text-slate-600">{t.assignee ?? "Unassigned"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Agent workload">
            {workload.length === 0 ? (
              <p className="p-4 text-sm text-slate-700">No assigned tickets yet.</p>
            ) : (
              <ul className="space-y-3 p-4 text-sm">
                {workload.map((w) => (
                  <li key={w.name}>
                    <div className="flex justify-between"><span>{w.name}</span><span className="tabular-nums">{w.count} active</span></div>
                    <div className="mt-1 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand" style={{ width: `${(w.count / max) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Recent activity">
            {activity.length === 0 ? (
              <p className="p-4 text-sm text-slate-700">Replies and notes will appear here.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {activity.map((a, i) => (
                  <li key={i} className="px-4 py-3">
                    {a.author} {a.kind === "internal" ? "added a note on" : "replied on"} #{a.number}
                    <span className="block text-xs text-slate-600">{when(a.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
