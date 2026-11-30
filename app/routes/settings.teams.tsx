import { data, Form, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { createTeam, deleteTeam, listTeams } from "../.server/workspace";
import { Panel } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "teams.manage")) throw redirect("/settings");

  return { teams: await listTeams(member) };
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "create" || intent === "delete") {
    const result = intent === "create" ? await createTeam(member, form.get("name")) : await deleteTeam(member, form.get("id"));
    return result.ok ? { saved: true as const } : data({ error: result.error }, { status: 400 });
  }

  throw new Response("Unknown action", { status: 400 });
}

export default function Teams() {
  const { teams } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <div className="max-w-xl space-y-6">
      <Panel title="Teams">
        {teams.length === 0 ? (
          <p className="p-4 text-sm text-slate-700">No teams yet. Add one below, then use it to route tickets.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {teams.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="font-medium">{t.name}</span>
                <Form method="post">
                  <input type="hidden" name="intent" value="delete" />
                  <input type="hidden" name="id" value={t.id} />
                  <button className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50">Delete</button>
                </Form>
              </li>
            ))}
          </ul>
        )}
        {result && "error" in result ? <p role="alert" className="px-4 pb-3 text-sm text-red-700">{result.error}</p> : null}
        <Form method="post" className="flex gap-2 border-t border-slate-100 p-4 text-sm">
          <input type="hidden" name="intent" value="create" />
          <label className="flex-1"><span className="sr-only">New team name</span><input name="name" required minLength={2} maxLength={60} placeholder="New team name" className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5" /></label>
          <button className="rounded-md bg-brand px-4 py-1.5 font-medium text-white">Add team</button>
        </Form>
      </Panel>
    </div>
  );
}
