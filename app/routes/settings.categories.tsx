import { data, Form, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { createCategory, deleteCategory, listCategories, listTeams } from "../.server/workspace";
import { Panel } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "categories.manage")) throw redirect("/settings");

  return { categories: await listCategories(member), teams: await listTeams(member) };
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "create" || intent === "delete") {
    const result = intent === "create" ? await createCategory(member, form.get("name"), form.get("team")) : await deleteCategory(member, form.get("id"));
    return result.ok ? { saved: true as const } : data({ error: result.error }, { status: 400 });
  }

  throw new Response("Unknown action", { status: 400 });
}

export default function Categories() {
  const { categories, teams } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const field = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm";

  return (
    <div className="max-w-xl space-y-6">
      <Panel title="Categories">
        {categories.length === 0 ? (
          <p className="p-4 text-sm text-slate-700">No categories yet. Requesters pick one when they open a ticket, and its default team gets the ticket.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {categories.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-slate-600">Default team: {c.team ?? "none"}</p>
                </div>
                <Form method="post">
                  <input type="hidden" name="intent" value="delete" />
                  <input type="hidden" name="id" value={c.id} />
                  <button className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50">Delete</button>
                </Form>
              </li>
            ))}
          </ul>
        )}
        {result && "error" in result ? <p role="alert" className="px-4 pb-3 text-sm text-red-700">{result.error}</p> : null}
        <Form method="post" className="flex flex-wrap gap-2 border-t border-slate-100 p-4">
          <input type="hidden" name="intent" value="create" />
          <label className="flex-1"><span className="sr-only">New category name</span><input name="name" required minLength={2} maxLength={60} placeholder="New category name" className={`${field} w-full`} /></label>
          <label><span className="sr-only">Default team</span>
            <select name="team" defaultValue="" className={field}>
              <option value="">No default team</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <button className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white">Add category</button>
        </Form>
      </Panel>
    </div>
  );
}
