import { Form, Link, useLoaderData, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { listTickets } from "../.server/tickets";
import { statuses } from "../lib/data";
import { PriorityBadge, StatusBadge, when } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "";
  const q = url.searchParams.get("q") ?? "";

  return { tickets: await listTickets(member, { status, q }), status, q, isStaff: can(member.role, "tickets.view_all") };
}

export default function Tickets() {
  const { tickets, status, q, isStaff } = useLoaderData<typeof loader>();
  const filtered = status !== "" || q !== "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-semibold">{isStaff ? "Tickets" : "My tickets"}</h1>

        <div className="flex flex-wrap items-center gap-2">
          <Form method="get" className="flex flex-wrap gap-2">
            <label className="text-sm">
              <span className="sr-only">Search tickets</span>
              <input type="search" name="q" defaultValue={q} placeholder="Search by number or subject" className="w-64 max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm" />
            </label>
            <label className="text-sm">
              <span className="sr-only">Filter by status</span>
              <select name="status" defaultValue={status} className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm">
                <option value="">All statuses</option>
                {statuses.map((s) => <option key={s} value={s} className="capitalize">{s}</option>)}
              </select>
            </label>
            <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">Apply</button>
          </Form>
          <Link to="/tickets/new" className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white">New ticket</Link>
        </div>
      </div>

      {tickets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-700">
          {filtered ? "No tickets match. Clear the search or choose a different status." : "No tickets yet. Create the first one with New ticket."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>{["Ticket", "Status", "Priority", "Assignee", "Updated"].map((h) => <th key={h} scope="col" className="px-4 py-2 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.map((t) => (
                <tr key={t.number}>
                  <td className="px-4 py-2.5">
                    <Link to={`/tickets/${t.number}`} className="font-medium text-brand hover:underline">#{t.number} {t.subject}</Link>
                    <span className="block text-xs text-slate-600">{[isStaff ? `From ${t.requester}` : null, t.category, t.team].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="px-4 py-2.5"><StatusBadge status={t.status} /></td>
                  <td className="px-4 py-2.5"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-4 py-2.5">{t.assignee ?? "Unassigned"}</td>
                  <td className="px-4 py-2.5 text-slate-700">{when(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
