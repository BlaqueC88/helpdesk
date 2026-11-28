import { data, Link, useFetcher, useLoaderData, useOutletContext, useParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { Lock } from "lucide-react";

import { suggestReply } from "../.server/ai";
import { requireMember } from "../.server/auth";
import { consumeMonthly, getEntitlement } from "../.server/entitlements";
import { can, requireCan } from "../.server/permissions";
import { currentRequester, sampleThread, tickets, type ShellContext } from "../lib/data";
import { Panel, PriorityBadge, StatusBadge } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  return { canSuggest: can(member.role, "ticket.suggest_reply") };
}

// Every step runs on the server: sign-in, permission, plan limit, then the AI call.
// Tickets are still sample data in milestone 2; milestone 3 reads the real thread with withTenant().
export async function action({ request, params }: ActionFunctionArgs) {
  const member = await requireMember(request);
  requireCan(member.role, "ticket.suggest_reply");

  const ticket = tickets.find((t) => String(t.number) === params.ticketId);
  if (!ticket) throw new Response("Not found", { status: 404 });

  const limit = Number(await getEntitlement(member.tenantId, "ai_suggestions_per_month"));
  if (!Number.isFinite(limit) || limit <= 0) {
    return data({ error: "AI suggestions are not included in this plan." }, { status: 403 });
  }
  if (!(await consumeMonthly(member.tenantId, "ai_suggestions", limit))) {
    return data({ error: "This workspace has used its AI suggestions for the month." }, { status: 429 });
  }

  try {
    // Only public messages are sent. Internal notes never reach the AI provider.
    const thread = sampleThread.filter((m) => m.kind === "public");
    return { suggestion: await suggestReply({ subject: ticket.subject, thread }) };
  } catch (error) {
    console.error("AI suggestion failed:", error);
    return data({ error: "Could not get a suggestion. Please try again." }, { status: 502 });
  }
}

export default function TicketDetail() {
  const { role } = useOutletContext<ShellContext>();
  const { canSuggest } = useLoaderData<typeof loader>();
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

          <ReplyBox canSuggest={canSuggest} />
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

function ReplyBox({ canSuggest }: { canSuggest: boolean }) {
  const fetcher = useFetcher<typeof action>();
  const result = fetcher.data;
  const suggestion = result && "suggestion" in result ? result.suggestion : null;
  const error = result && "error" in result ? result.error : null;

  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4">
      <label htmlFor="reply" className="text-sm font-medium">Reply</label>
      <textarea
        id="reply"
        key={suggestion?.text ?? "empty"}
        defaultValue={suggestion?.text ?? ""}
        disabled={!suggestion}
        rows={5}
        className="mt-2 w-full rounded-md border border-slate-300 bg-white p-2 text-sm disabled:border-slate-200 disabled:bg-slate-50"
      />

      {suggestion ? (
        <p className="mt-2 text-xs text-slate-700">
          {suggestion.provider === "mock" ? "Mock draft: no AI key is configured on the server." : `AI draft (${suggestion.model}).`}{" "}
          Read it, edit it and check it before sending. Personal details were masked before it was generated.
        </p>
      ) : null}
      {error ? <p role="alert" className="mt-2 text-sm text-red-700">{error}</p> : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canSuggest ? (
          <fetcher.Form method="post">
            <button disabled={fetcher.state !== "idle"} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-60">
              {fetcher.state !== "idle" ? "Drafting..." : "Suggest a reply"}
            </button>
          </fetcher.Form>
        ) : null}
        <button disabled className="rounded-md bg-slate-200 px-3 py-1.5 text-sm text-slate-600">Send reply</button>
        <span className="text-xs text-slate-600">Sending and saving replies arrive in milestone 3.</span>
      </div>
    </div>
  );
}
