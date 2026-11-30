import { data, Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";
import { getWorkspace, updateWorkspace } from "../.server/workspace";
import { brandColors } from "../lib/data";
import { Panel, when } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "settings.manage")) throw redirect("/settings/teams");

  return getWorkspace(member);
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const form = await request.formData();
  const result = await updateWorkspace(member, { name: form.get("name"), brandColor: form.get("brandColor") });

  return result.ok ? { saved: true as const } : data({ error: result.error }, { status: 400 });
}

export default function WorkspaceSettings() {
  const ws = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Panel title="Workspace and branding">
          <Form method="post" className="space-y-4 p-4 text-sm">
            <label className="block">Workspace name<input name="name" defaultValue={ws.name} required minLength={2} maxLength={60} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2" /></label>

            <fieldset>
              <legend>Accent colour</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {brandColors.map((c) => (
                  <label key={c.value} className="flex items-center gap-2 rounded-md border border-slate-300 px-3 py-1.5">
                    <input type="radio" name="brandColor" value={c.value} defaultChecked={c.value === ws.brandColor} />
                    <span aria-hidden className="inline-block size-4 rounded-full" style={{ background: c.value }} />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>

            {result && "error" in result ? <p role="alert" className="text-red-700">{result.error}</p> : null}
            {result && "saved" in result ? <p role="status" className="text-emerald-800">Saved.</p> : null}
            <button disabled={busy} className="rounded-md bg-brand px-4 py-2 font-medium text-white disabled:opacity-60">{busy ? "Saving..." : "Save"}</button>
          </Form>
        </Panel>
      </div>

      <Panel title="Plan and usage">
        <dl className="divide-y divide-slate-100 text-sm">
          {[
            ["Plan", ws.plan],
            ["Status", ws.status],
            ["Trial ends", ws.trialEndsAt ? when(ws.trialEndsAt) : "Not on a trial"],
            ["Agents and managers", `${ws.agents.used} of ${ws.agents.limit}`],
            ["AI suggestions this month", `${ws.ai.used} of ${ws.ai.limit}`],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-slate-700">{label}</dt><dd className="capitalize">{value}</dd></div>
          ))}
        </dl>
        <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-600">Limits come from the plan's entitlements. Changing plans arrives with billing.</p>
      </Panel>
    </div>
  );
}
