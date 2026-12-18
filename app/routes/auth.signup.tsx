import { data, Form, Link, redirect, useActionData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { getMember, signUp } from "../.server/auth";
import { guardSignUp, tooManyResponse } from "../.server/limits";

export async function loader({ request }: LoaderFunctionArgs) {
  if (await getMember(request)) throw redirect("/");
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  const decision = await guardSignUp(request);
  if (!decision.allowed) return tooManyResponse(decision);

  const result = await signUp(Object.fromEntries(await request.formData()));

  if (!result.ok) return data({ error: result.error }, { status: 400 });

  return redirect("/", { headers: { "Set-Cookie": result.cookie } });
}

export default function SignUp() {
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-xl font-semibold">Create your workspace</h1>
      <p className="mt-1 text-sm text-slate-700">You become the workspace admin and start a 14-day trial.</p>

      <Form method="post" className="mt-6 space-y-4">
        <label className="block text-sm">Company or team name<input name="workspace" required className={input} /></label>
        <label className="block text-sm">Your name<input name="name" autoComplete="name" required className={input} /></label>
        <label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required className={input} /></label>
        <label className="block text-sm">Password (10 characters or more)<input name="password" type="password" autoComplete="new-password" required minLength={10} className={input} /></label>
        {result?.error ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : null}
        <button disabled={busy} className="w-full rounded-md bg-brand px-3 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Creating..." : "Create workspace"}</button>
      </Form>

      <p className="mt-4 text-sm text-slate-700">Already have an account? <Link to="/auth/signin" className="text-brand hover:underline">Sign in</Link></p>
    </main>
  );
}
