import { data, Form, Link, redirect, useActionData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { getMember, signIn } from "../.server/auth";
import { guardSignIn, recordSignInFailure, tooManyResponse } from "../.server/limits";

export async function loader({ request }: LoaderFunctionArgs) {
  if (await getMember(request)) throw redirect("/");
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  const form = Object.fromEntries(await request.formData());
  const email = typeof form.email === "string" ? form.email : "";

  const decision = await guardSignIn(request, email);
  if (!decision.allowed) return tooManyResponse(decision);

  const result = await signIn(form);

  if (!result.ok) {
    await recordSignInFailure(email);
    return data({ error: result.error }, { status: 400 });
  }

  return redirect("/", { headers: { "Set-Cookie": result.cookie } });
}

export default function SignIn() {
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-xl font-semibold">Sign in</h1>

      <Form method="post" className="mt-6 space-y-4">
        <label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required className={input} /></label>
        <label className="block text-sm">Password<input name="password" type="password" autoComplete="current-password" required className={input} /></label>
        {result?.error ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : null}
        <button disabled={busy} className="w-full rounded-md bg-brand px-3 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Signing in..." : "Sign in"}</button>
      </Form>

      <p className="mt-4 text-sm text-slate-700">New here? <Link to="/auth/signup" className="text-brand hover:underline">Create a workspace</Link></p>
    </main>
  );
}
