import { data, Form, redirect, useActionData, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { changeRole, createInvitation, listInvitations, listMembers, revokeInvitation } from "../.server/members";
import { can } from "../.server/permissions";
import { memberRoleLabels } from "../lib/data";
import { Panel, when } from "../lib/ui";

const roleOptions = Object.entries(memberRoleLabels);

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "members.manage")) throw redirect("/settings");

  return { members: await listMembers(member), invitations: await listInvitations(member) };
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "invite") {
    const result = await createInvitation(member, { email: form.get("email"), role: form.get("role") });
    return result.ok ? { link: `${new URL(request.url).origin}${result.path}` } : data({ error: result.error }, { status: 400 });
  }

  if (intent === "role") {
    const result = await changeRole(member, form.get("userId"), form.get("role"));
    return result.ok ? { saved: true as const } : data({ error: result.error }, { status: 400 });
  }

  if (intent === "revoke") {
    const result = await revokeInvitation(member, form.get("id"));
    return result.ok ? { saved: true as const } : data({ error: result.error }, { status: 400 });
  }

  throw new Response("Unknown action", { status: 400 });
}

export default function Members() {
  const { members, invitations } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const link = result && "link" in result ? result.link : null;
  const error = result && "error" in result ? result.error : null;
  const field = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";

  return (
    <div className="space-y-6">
      <Panel title="Invite someone">
        <Form method="post" className="flex flex-wrap items-end gap-3 p-4 text-sm">
          <input type="hidden" name="intent" value="invite" />
          <label>Email<input name="email" type="email" required className={`${field} mt-1 block w-64 max-w-full`} /></label>
          <label>Role<select name="role" defaultValue="support_agent" className={`${field} mt-1 block`}>{roleOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <button className="rounded-md bg-brand px-4 py-1.5 font-medium text-white">Create invite link</button>
        </Form>
        {error ? <p role="alert" className="px-4 pb-4 text-sm text-red-700">{error}</p> : null}
        {link ? (
          <div className="border-t border-slate-100 p-4 text-sm">
            <p>Copy this link and send it to them. It is shown only once and works for 7 days.</p>
            <code className="mt-2 block select-all break-all rounded bg-slate-100 p-2 text-xs">{link}</code>
            <p className="mt-2 text-xs text-slate-600">Email sending is not built yet, so you share the link yourself.</p>
          </div>
        ) : null}
      </Panel>

      <Panel title="Members">
        <ul className="divide-y divide-slate-100 text-sm">
          {members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{m.name}</p>
                <p className="text-xs text-slate-600">{m.email}, joined {when(m.joinedAt)}</p>
              </div>
              <Form method="post" className="flex items-center gap-2">
                <input type="hidden" name="intent" value="role" />
                <input type="hidden" name="userId" value={m.id} />
                <label><span className="sr-only">Role for {m.name}</span><select name="role" defaultValue={m.role} className={field}>{roleOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <button className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50">Save</button>
              </Form>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Pending invitations">
        {invitations.length === 0 ? (
          <p className="p-4 text-sm text-slate-700">No pending invitations.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{i.email}</p>
                  <p className="text-xs text-slate-600">{memberRoleLabels[i.role]}, expires {when(i.expiresAt)}</p>
                </div>
                <Form method="post">
                  <input type="hidden" name="intent" value="revoke" />
                  <input type="hidden" name="id" value={i.id} />
                  <button className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50">Withdraw</button>
                </Form>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
