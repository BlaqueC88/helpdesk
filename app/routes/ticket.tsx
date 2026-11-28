import { Link, useOutletContext, useParams } from "react-router";
import { Lock } from "lucide-react";

import { currentRequester, sampleThread, tickets, type ShellContext } from "../lib/data";
import { Panel, PriorityBadge, StatusBadge } from "../lib/ui";

export default function TicketDetail() {
  const { role } = useOutletContext<ShellContext>();
  const { ticketId } = useParams();
  const ticket = tickets.find((t) => String(t.number) === ticketId);

  // Another requester's ticket looks exactly like a missing one, as the server will.
  if (!ticket || (role === "requester" && ticket.requester !== currentRequester)) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Ticket not found</h1>
        <Link to="/tickets" className="text-sm text-brand hover:underline">Back to tickets</Link>
      </div>
    );
  }

  // Prototype only: internal notes must be removed by the server query, not hidden here.
  const thread = sampleThread.filter((m) => m.kind === "public" || role !== "requester");

  const details: [string, React.ReactNode][] = [
    ["Status", <StatusBadge key="s" status={ticket.status} />],
    ["Priority", <PriorityBadge key="p" priority={ticket.priority} />],
    ["Requester", ticket.requester],
    ["Assignee", ticket.assignee ?? "Unassigned"],
    ["Team", ticket.team],
    ["Category", ticket.category],
    ["Updated", ticket.updated],
  ];

  return (
    <div className="space-y-4">
      <Link to="/tickets" className="text-sm text-brand hover:underline">Back to tickets</Link>
      <h1 className="text-xl font-semibold">#{ticket.number} {ticket.subject}</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <ol className="space-y-3">
            {thread.map((m) =>
              m.kind === "internal" ? (
                <li key={m.at} className="rounded-lg border border-amber-300 border-l-4 bg-amber-50 p-4 text-sm">
                  <p className="flex items-center gap-1.5 font-medium text-amber-900">
                    <Lock className="size-3.5" aria-hidden /> Internal note by {m.author}, {m.at}
                  </p>
                  <p className="mt-1 text-xs text-amber-900">The requester cannot see this.</p>
                  <p className="mt-2">{m.body}</p>
                </li>
              ) : (
                <li key={m.at} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                  <p className="font-medium">{m.author} <span className="font-normal text-slate-600">{m.at}</span></p>
                  <p className="mt-2">{m.body}</p>
                </li>
              ),
            )}
          </ol>

          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4">
            <label htmlFor="reply" className="text-sm font-medium">Reply</label>
            <textarea id="reply" disabled rows={3} className="mt-2 w-full rounded-md border border-slate-200 bg-slate-50 p-2 text-sm" />
            <p className="mt-2 text-xs text-slate-600">Replies and internal notes are not connected yet. They arrive in milestone 3.</p>
          </div>
        </div>

        <Panel title="Details">
          <dl className="divide-y divide-slate-100 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-slate-700">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  );
}
