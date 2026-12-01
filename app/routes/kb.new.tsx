import { data, Form, Link, redirect, useActionData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { createArticle } from "../.server/kb";
import { can } from "../.server/permissions";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  if (!can(member.role, "kb.manage")) throw redirect("/knowledge-base");

  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const form = await request.formData();
  const result = await createArticle(member, { title: form.get("title"), body: form.get("body"), published: form.get("published") });

  if (!result.ok) return data({ error: result.error }, { status: 400 });

  return redirect(`/knowledge-base/${result.id}`);
}

export default function NewArticle() {
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

  return (
    <div className="max-w-2xl space-y-4">
      <Link to="/knowledge-base" className="text-sm text-brand hover:underline">Back to the knowledge base</Link>
      <h1 className="text-xl font-semibold">New article</h1>

      <Form method="post" className="space-y-4">
        <label className="block text-sm">Title<input name="title" required minLength={3} maxLength={150} className={input} /></label>
        <label className="block text-sm">Article text (plain text, blank lines start new paragraphs)<textarea name="body" required minLength={10} maxLength={20000} rows={12} className={input} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" /> Publish so requesters can read it (leave unticked to keep a draft)</label>
        {result?.error ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : null}
        <button disabled={busy} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Saving..." : "Save article"}</button>
      </Form>
    </div>
  );
}
