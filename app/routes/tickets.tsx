import { useState } from "react";
import { Link, useOutletContext } from "react-router";

import { currentRequester, tickets, type ShellContext, type Status } from "../lib/data";
import { PriorityBadge, StatusBadge } from "../lib/ui";

export default function Tickets() {
  const { role } = useOutletContext<ShellContext>();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | "all">("all");

  // Prototype only: in the real app, "requesters see only their own tickets"
  // is enforced in the server query and in a database policy, never in the browser.
  const visible = tickets
    .filter((t) => role !== "requester" || t.requester === currentRequester)
    .filter((t) => status === "all" || t.status === status)
    .filter((t) => `${t.number} ${t.subject}`.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-semibold">{role === "requester" ? "My tickets" : "Tickets"}</h1>

        <div className="flex flex-wrap gap-2">
          <label className="text-sm">
            <span className="sr-only">Search tickets</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by number or subject"
              className="w-64 max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </label>

          <label className="text-sm">
            <span className="sr-only">Filter by status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as Status | "all")}
              className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="pending">Pending</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </label>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-700">
          No tickets match. Clear the search or choose a different status.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                {["Ticket", "Status", "Priority", "Assignee", "Updated"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((t) => (
                <tr key={t.number}>
                  <td className="px-4 py-2.5">
                    <Link to={`/tickets/${t.number}`} className="font-medium text-brand hover:underline">
                      #{t.number} {t.subject}
                    </Link>
                    <span className="block text-xs text-slate-600">
                      {t.category}, {t.team}
                    </span>
                  </td>
                  <td className="px-4 py-2.5"><StatusBadge status={t.status} /></td>
                  <td className="px-4 py-2.5"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-4 py-2.5">{t.assignee ?? "Unassigned"}</td>
                  <td className="px-4 py-2.5 text-slate-700">{t.updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
