import { redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { getReport } from "../.server/reports";
import { duration, Panel } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "reports.view")) throw redirect("/");

  return getReport(member);
}

const percent = (met: number, breached: number) => (met + breached === 0 ? "No data" : `${Math.round((met / (met + breached)) * 100)}%`);

export default function Reports() {
  const r = useLoaderData<typeof loader>();
  const max = Math.max(1, ...r.volume.map((v) => v.count));
  const cards = [
    ["Tickets opened", String(r.total)],
    ["Resolved", String(r.resolved)],
    ["Median first response", duration(r.medianFirstResponse)],
    ["Median resolution", duration(r.medianResolution)],
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Reports</h1>
        <p className="mt-1 text-sm text-slate-700">The last 30 days. Targets use wall-clock time; business hours and per-workspace targets come later.</p>
      </div>

      {r.total === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-700">No tickets in the last 30 days yet. Reports fill in as tickets arrive.</p>
      ) : null}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-white p-4">
            <dt className="text-sm text-slate-700">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <Panel title="Tickets opened per day">
        <div className="p-4">
          <div className="flex h-32 items-end gap-0.5" role="img" aria-label={`Tickets opened per day over the last 30 days, ${r.total} in total`}>
            {r.volume.map((v) => (
              <div key={v.day} title={`${v.day}: ${v.count}`} className="flex-1 rounded-t bg-brand" style={{ height: `${v.count === 0 ? 1 : Math.max(6, (v.count / max) * 100)}%` }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-xs text-slate-600"><span>{r.volume[0].day}</span><span>Most in one day: {max === 1 && r.total === 0 ? 0 : max}</span><span>{r.volume[r.volume.length - 1].day}</span></div>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="SLA compliance">
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between gap-4 px-4 py-3"><dt>First response within target</dt><dd className="font-semibold tabular-nums">{percent(r.sla.frMet, r.sla.frBreached)} <span className="font-normal text-slate-600">({r.sla.frMet} met, {r.sla.frBreached} missed)</span></dd></div>
            <div className="flex justify-between gap-4 px-4 py-3"><dt>Resolved within target</dt><dd className="font-semibold tabular-nums">{percent(r.sla.resMet, r.sla.resBreached)} <span className="font-normal text-slate-600">({r.sla.resMet} met, {r.sla.resBreached} missed)</span></dd></div>
          </dl>
          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-700"><tr><th scope="col" className="px-4 py-2 font-medium">Priority</th><th scope="col" className="px-4 py-2 font-medium">First response</th><th scope="col" className="px-4 py-2 font-medium">Resolution</th><th scope="col" className="px-4 py-2 font-medium">Tickets</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {r.priorityCounts.map((p) => (
                  <tr key={p.priority}><td className="px-4 py-2 capitalize">{p.priority}</td><td className="px-4 py-2">{duration(p.target.firstResponseMin)}</td><td className="px-4 py-2">{duration(p.target.resolutionMin)}</td><td className="px-4 py-2 tabular-nums">{p.count}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Agent workload">
          {r.workload.length === 0 ? (
            <p className="p-4 text-sm text-slate-700">No assigned tickets yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-slate-700"><tr><th scope="col" className="px-4 py-2 font-medium">Agent</th><th scope="col" className="px-4 py-2 font-medium">Open now</th><th scope="col" className="px-4 py-2 font-medium">Resolved (30 days)</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {r.workload.map((w) => <tr key={w.name}><td className="px-4 py-2">{w.name}</td><td className="px-4 py-2 tabular-nums">{w.open}</td><td className="px-4 py-2 tabular-nums">{w.resolved}</td></tr>)}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </div>
  );
}
