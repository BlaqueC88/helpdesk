import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { deleteArticle, getArticle, updateArticle } from "../.server/kb";
import { can } from "../.server/permissions";
import { Panel, when } from "../lib/ui";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  const article = await getArticle(member, params.articleId ?? "");

  // A draft you may not read looks exactly like an article that does not exist.
  if (!article) throw new Response("Article not found", { status: 404 });

  return { article, canManage: can(member.role, "kb.manage") };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const member = await requireMember(request);
  const form = await request.formData();
  const id = params.articleId ?? "";

  if (form.get("intent") === "delete") {
    await deleteArticle(member, id);
    return redirect("/knowledge-base");
  }

  const result = await updateArticle(member, id, { title: form.get("title"), body: form.get("body"), published: form.get("published") });
  return result.ok ? { saved: true as const } : data({ error: result.error }, { status: 400 });
}

export default function Article() {
  const { article, canManage } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const input = "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

  return (
    <div className="max-w-2xl space-y-5">
      <Link to="/knowledge-base" className="text-sm text-brand hover:underline">Back to the knowledge base</Link>

      <article>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold">{article.title}</h1>
          {!article.published ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-600/25">Draft</span> : null}
        </div>
        <p className="mt-1 text-xs text-slate-600">Updated {when(article.updatedAt)}</p>
        <div className="mt-4 whitespace-pre-wrap text-sm leading-6">{article.body}</div>
      </article>

      {canManage ? (
        <Panel title="Edit article">
          <Form method="post" className="space-y-4 p-4">
            <label className="block text-sm">Title<input name="title" defaultValue={article.title} required minLength={3} maxLength={150} className={input} /></label>
            <label className="block text-sm">Article text<textarea name="body" defaultValue={article.body} required minLength={10} maxLength={20000} rows={10} className={input} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={article.published} /> Published</label>
            {result && "error" in result ? <p role="alert" className="text-sm text-red-700">{result.error}</p> : null}
            {result && "saved" in result ? <p role="status" className="text-sm text-emerald-800">Saved.</p> : null}
            <div className="flex gap-2">
              <button disabled={busy} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">Save changes</button>
              <button name="intent" value="delete" formNoValidate className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50">Delete</button>
            </div>
          </Form>
        </Panel>
      ) : null}
    </div>
  );
}
