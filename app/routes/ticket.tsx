import { useEffect, useState } from "react";
import { data, Link, useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { Lock } from "lucide-react";

import { suggestReply } from "../.server/ai";
import { guardAiReply, tooManyResponse } from "../.server/limits";
import { requireMember } from "../.server/auth";
import { consumeMonthly, getEntitlement } from "../.server/entitlements";
import { can, requireCan } from "../.server/permissions";
import { addMessage, getTicket, listAssignable, updateTicket } from "../.server/tickets";
import { getTicketOptions } from "../.server/workspace";
import { priorities, statuses } from "../lib/data";
import { Panel, PriorityBadge, StatusBadge, when } from "../lib/ui";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  const found = await getTicket(member, Number(params.ticketId));

  // A ticket you may not see looks exactly like a ticket that does not exist.
  if (!found) throw new Response("Ticket not found", { status: 404 });

  return {
    ...found,
    can: {
      note: can(member.role, "notes.create"),
      suggest: can(member.role, "ticket.suggest_reply"),
      update: can(member.role, "tickets.update"),
      assign: can(member.role, "tickets.assign"),
    },
    assignable: can(member.role, "tickets.assign") ? await listAssignable(member) : [],
    options: await getTicketOptions(member),
  };
}

// Every step runs on the server: sign-in, permission, plan limit, database rules, then the AI call.
export async function action({ request, params }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const number = Number(params.ticketId);
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "reply" || intent === "note") {
    const result = await addMessage(member, number, intent === "note" ? "internal" : "public", form.get("body"));
    return result.ok ? { sent: true as const } : data({ error: result.error }, { status: 400 });
  }

  if (intent === "update") {
    const result = await updateTicket(member, number, {
      status: form.get("status"),
      priority: form.get("priority"),
      assignee: form.has("assignee") ? form.get("assignee") : undefined,
      category: form.has("category") ? form.get("category") : undefined,
      team: form.has("team") ? form.get("team") : undefined,
    });
    return result.ok ? { updated: true as const } : data({ error: result.error }, { status: 400 });
  }

  if (intent === "suggest") {
    requireCan(member.role, "ticket.suggest_reply");

    const decision = await guardAiReply(member.userId);
    if (!decision.allowed) return tooManyResponse(decision);

    const found = await getTicket(member, number);
    if (!found) throw new Response("Ticket not found", { status: 404 });

    const limit = Number(await getEntitlement(member.tenantId, "ai_suggestions_per_month"));
    if (!Number.isFinite(limit) || limit <= 0) return data({ error: "AI suggestions are not included in this plan." }, { status: 403 });
    if (!(await consumeMonthly(member.tenantId, "ai_suggestions", limit))) {
      return data({ error: "This workspace has used its AI suggestions for the month." }, { status: 429 });
    }

    try {
      // Only public messages are sent. Internal notes never reach the AI provider.
      const thread = found.conversation
        .filter((m) => m.kind === "public")
        .map((m) => ({ author: m.author, at: m.at.toLocaleString("en-ZA"), body: m.body }));

      return { suggestion: await suggestReply({ subject: found.ticket.subject, thread }) };
    } catch (error) {
      console.error("AI suggestion failed:", error);
      return data({ error: "Could not get a suggestion. Please try again." }, { status: 502 });
    }
  }

  throw new Response("Unknown action", { status: 400 });
}

export default function TicketDetail() {
  const { ticket, conversation, can: allowed, assignable, options } = useLoaderData<typeof loader>();
  const compose = useFetcher<typeof action>();
  const details = useFetcher<typeof action>();
  const [text, setText] = useState("");

  const result = compose.data;
  const suggestion = result && "suggestion" in result ? result.suggestion : null;
  const error = result && "error" in result ? result.error : null;
  const detailsError = details.data && "error" in details.data ? details.data.error : null;
  const busy = compose.state !== "idle";
  const field = "mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm capitalize";

  useEffect(() => { if (suggestion) setText(suggestion.text); }, [suggestion]);
  useEffect(() => { if (result && "sent" in result) setText(""); }, [result]);

  return (
    <div className="space-y-4">
      <Link to="/tickets" className="text-sm text-brand hover:underline">Back to tickets</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">#{ticket.number} {ticket.subject}</h1>
        <StatusBadge status={ticket.status} />
        <PriorityBadge priority={ticket.priority} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <ol className="space-y-3">
            {conversation.map((m, i) =>
              m.kind === "internal" ? (
                <li key={i} className="rounded-lg border border-amber-300 border-l-4 bg-amber-50 p-4 text-sm">
                  <p className="flex items-center gap-1.5 font-medium text-amber-900"><Lock className="size-3.5" aria-hidden /> Internal note by {m.author}, {when(m.at)}</p>
                  <p className="mt-1 text-xs text-amber-900">The requester cannot see this.</p>
                  <p className="mt-2 whitespace-pre-wrap">{m.body}</p>
                </li>
              ) : (
                <li key={i} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                  <p className="font-medium">{m.author} <span className="font-normal text-slate-600">{when(m.at)}</span></p>
                  <p className="mt-2 whitespace-pre-wrap">{m.body}</p>
                </li>
              ),
            )}
          </ol>

          <compose.Form method="post" className="rounded-lg border border-slate-200 bg-white p-4">
            <label htmlFor="reply" className="text-sm font-medium">Reply</label>
            <textarea id="reply" name="body" required rows={5} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className="mt-2 w-full rounded-md border border-slate-300 bg-white p-2 text-sm" />

            {suggestion ? (
              <p className="mt-2 text-xs text-slate-700">
                {suggestion.provider === "mock" ? "Mock draft: no AI key is configured on the server." : `AI draft (${suggestion.model}).`}{" "}
                Read it, edit it and check it before sending. Personal details were masked before it was generated.
              </p>
            ) : null}
            {error ? <p role="alert" className="mt-2 text-sm text-red-700">{error}</p> : null}

            <div className="mt-3 flex flex-wrap gap-2">
              <button name="intent" value="reply" disabled={busy} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60">Send reply</button>
              {allowed.note ? <button name="intent" value="note" disabled={busy} className="rounded-md border border-amber-400 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 disabled:opacity-60">Add internal note</button> : null}
              {allowed.suggest ? <button name="intent" value="suggest" formNoValidate disabled={busy} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-60">{busy && compose.formData?.get("intent") === "suggest" ? "Drafting..." : "Suggest a reply"}</button> : null}
            </div>
          </compose.Form>
        </div>

        <Panel title="Details">
          {allowed.update ? (
            <details.Form method="post" className="space-y-3 border-b border-slate-100 p-4 text-sm">
              <input type="hidden" name="intent" value="update" />
              <label className="block">Status<select name="status" defaultValue={ticket.status} className={field}>{statuses.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
              <label className="block">Priority<select name="priority" defaultValue={ticket.priority} className={field}>{priorities.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
              {allowed.assign ? (
                <label className="block">Assignee
                  <select name="assignee" defaultValue={ticket.assigneeId ?? ""} className={field.replace(" capitalize", "")}>
                    <option value="">Unassigned</option>
                    {assignable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
              ) : null}
              <label className="block">Category<select name="category" defaultValue={ticket.categoryId ?? ""} className={field.replace(" capitalize", "")}><option value="">None</option>{options.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="block">Team<select name="team" defaultValue={ticket.teamId ?? ""} className={field.replace(" capitalize", "")}><option value="">None</option>{options.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              {detailsError ? <p role="alert" className="text-red-700">{detailsError}</p> : null}
              <button disabled={details.state !== "idle"} className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-60">{details.state !== "idle" ? "Saving..." : "Save changes"}</button>
            </details.Form>
          ) : null}
          <dl className="divide-y divide-slate-100 text-sm">
            {[
              ["Requester", ticket.requester],
              ["Assignee", ticket.assignee ?? "Unassigned"],
              ["Category", ticket.category ?? "None"],
              ...(allowed.update ? [["Team", ticket.team ?? "None"]] : []),
              ["Opened", when(ticket.createdAt)],
              ["Updated", when(ticket.updatedAt)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-slate-700">{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  );
}
