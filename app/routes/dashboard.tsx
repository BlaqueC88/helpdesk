import { Link, Navigate, useOutletContext } from "react-router";

import { activity, getHighPriority, getStats, getWorkload, type ShellContext } from "../lib/data";
import { Panel, PriorityBadge, StatusBadge } from "../lib/ui";

export default function Dashboard() {
  const { role } = useOutletContext<ShellContext>();

  if (role === "requester") return <Navigate to="/tickets" replace />;

  const stats = getStats();
  const workload = getWorkload();
  const max = Math.max(1, ...workload.map((w) => w.count));
  const cards = [
    ["Open", stats.open],
    ["Unresolved", stats.unresolved],
    ["High priority", stats.highPriority],
    ["Unassigned", stats.unassigned],
  ] as const;

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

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
            <ul className="divide-y divide-slate-100">
              {getHighPriority().map((t) => (
                <li key={t.number} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                  <Link to={`/tickets/${t.number}`} className="font-medium text-brand hover:underline">
                    #{t.number} {t.subject}
                  </Link>
                  <PriorityBadge priority={t.priority} />
                  <StatusBadge status={t.status} />
                  <span className="text-slate-600">{t.assignee ?? "Unassigned"}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Agent workload">
            <ul className="space-y-3 p-4 text-sm">
              {workload.map((w) => (
                <li key={w.name}>
                  <div className="flex justify-between">
                    <span>{w.name}</span>
                    <span className="tabular-nums">{w.count} active</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded bg-slate-100">
                    <div className="h-1.5 rounded bg-brand" style={{ width: `${(w.count / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Recent activity">
            <ul className="divide-y divide-slate-100 text-sm">
              {activity.map((a) => (
                <li key={a.text} className="px-4 py-3">
                  {a.text}
                  <span className="block text-xs text-slate-600">{a.at}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
