import { useEffect, useState } from "react";
import { data, Form, Link, redirect, useActionData, useFetcher, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { createTicket } from "../.server/tickets";
import { getTicketOptions } from "../.server/workspace";
import { priorities } from "../lib/data";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  return { canSetPriority: can(member.role, "tickets.update"), categories: (await getTicketOptions(member)).categories };
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const result = await createTicket(member, Object.fromEntries(await request.formData()));

  if (!result.ok) return data({ error: result.error }, { status: 400 });

  return redirect(`/tickets/${result.number}`);
}

export default function NewTicket() {
  const { canSetPriority, categories } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";
  const [subject, setSubject] = useState("");
  const finder = useFetcher<typeof import("./kb.suggest").loader>();
  const suggestions = subject.trim().length >= 4 ? (finder.data?.articles ?? []) : [];

  // Suggest published help articles while the person types, before they send a ticket.
  useEffect(() => {
    const text = subject.trim();
    if (text.length < 4) return;
    const timer = setTimeout(() => finder.load(`/knowledge-base/suggest?q=${encodeURIComponent(text)}`), 400);
    return () => clearTimeout(timer);
  }, [subject]);

  return (
    <div className="max-w-xl space-y-4">
      <Link to="/tickets" className="text-sm text-brand hover:underline">Back to tickets</Link>
      <h1 className="text-xl font-semibold">New ticket</h1>

      <Form method="post" className="space-y-4">
        <label className="block text-sm">Subject<input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} required minLength={3} maxLength={150} className={input} /></label>
        {suggestions.length > 0 ? (
          <aside className="rounded-md border border-sky-200 bg-sky-50 p-3 text-sm">
            <p className="font-medium text-sky-900">These articles might already answer this</p>
            <ul className="mt-1 list-disc pl-5">
              {suggestions.map((a) => <li key={a.id}><Link to={`/knowledge-base/${a.id}`} target="_blank" rel="noopener" className="text-brand hover:underline">{a.title}</Link></li>)}
            </ul>
          </aside>
        ) : null}
        <label className="block text-sm">What do you need help with?<textarea name="description" required minLength={5} maxLength={5000} rows={6} className={input} /></label>
        {categories.length > 0 ? (
          <label className="block text-sm">Category
            <select name="category" defaultValue="" className={input}>
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        ) : null}
        {canSetPriority ? (
          <label className="block text-sm">Priority
            <select name="priority" defaultValue="normal" className={input}>
              {priorities.map((p) => <option key={p} value={p} className="capitalize">{p}</option>)}
            </select>
          </label>
        ) : null}
        {result?.error ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : null}
        <button disabled={busy} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Creating..." : "Create ticket"}</button>
      </Form>
    </div>
  );
}
