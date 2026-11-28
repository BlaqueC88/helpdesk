import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { createTicket } from "../.server/tickets";
import { priorities } from "../lib/data";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  return { canSetPriority: can(member.role, "tickets.update") };
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const result = await createTicket(member, Object.fromEntries(await request.formData()));

  if (!result.ok) return data({ error: result.error }, { status: 400 });

  return redirect(`/tickets/${result.number}`);
}

export default function NewTicket() {
  const { canSetPriority } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

  return (
    <div className="max-w-xl space-y-4">
      <Link to="/tickets" className="text-sm text-brand hover:underline">Back to tickets</Link>
      <h1 className="text-xl font-semibold">New ticket</h1>

      <Form method="post" className="space-y-4">
        <label className="block text-sm">Subject<input name="subject" required minLength={3} maxLength={150} className={input} /></label>
        <label className="block text-sm">What do you need help with?<textarea name="description" required minLength={5} maxLength={5000} rows={6} className={input} /></label>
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
