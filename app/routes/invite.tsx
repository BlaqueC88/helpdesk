import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { guardInviteAccept, tooManyResponse } from "../.server/limits";
import { acceptInvitation, getInvitation } from "../.server/members";
import { memberRoleLabels } from "../lib/data";

export async function loader({ params }: LoaderFunctionArgs) {
  return { invitation: await getInvitation(params.token ?? "") };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const decision = await guardInviteAccept(request);
  if (!decision.allowed) return tooManyResponse(decision);

  const result = await acceptInvitation(params.token ?? "", Object.fromEntries(await request.formData()));

  if (!result.ok) return data({ error: result.error }, { status: 400 });

  return redirect("/", { headers: { "Set-Cookie": result.cookie } });
}

export default function Invite() {
  const { invitation } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

  if (!invitation) {
    return (
      <main className="mx-auto max-w-sm px-4 py-16">
        <h1 className="text-xl font-semibold">This invitation is not valid</h1>
        <p className="mt-2 text-sm text-slate-700">It may have expired, been used, or been withdrawn. Ask the workspace admin for a new link.</p>
        <Link to="/auth/signin" className="mt-4 inline-block text-sm text-brand hover:underline">Go to sign in</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-xl font-semibold">Join {invitation.tenantName}</h1>
      <p className="mt-1 text-sm text-slate-700">You are invited as {memberRoleLabels[invitation.role]?.toLowerCase() ?? invitation.role}. Your sign-in email will be {invitation.email}.</p>

      <Form method="post" className="mt-6 space-y-4">
        <label className="block text-sm">Your name<input name="name" autoComplete="name" required className={input} /></label>
        <label className="block text-sm">Choose a password (10 characters or more)<input name="password" type="password" autoComplete="new-password" required minLength={10} className={input} /></label>
        {result?.error ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : null}
        <button disabled={busy} className="w-full rounded-md bg-brand px-3 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Joining..." : "Join workspace"}</button>
      </Form>
    </main>
  );
}
