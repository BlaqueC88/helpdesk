import { Form, Link, useLoaderData, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { listArticles } from "../.server/kb";
import { can } from "../.server/permissions";
import { when } from "../lib/ui";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  const q = new URL(request.url).searchParams.get("q") ?? "";

  return { articles: await listArticles(member, q), q, canManage: can(member.role, "kb.manage") };
}

export default function KnowledgeBase() {
  const { articles, q, canManage } = useLoaderData<typeof loader>();

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-semibold">Knowledge base</h1>
        {canManage ? <Link to="/knowledge-base/new" className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white">New article</Link> : null}
      </div>

      <Form method="get" className="flex gap-2">
        <label className="flex-1"><span className="sr-only">Search articles</span><input type="search" name="q" defaultValue={q} placeholder="Search help articles" className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm" /></label>
        <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">Search</button>
      </Form>

      {articles.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-700">
          {q ? "No articles match that search." : canManage ? "No articles yet. Write the first one with New article." : "No help articles have been published yet."}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {articles.map((a) => (
            <li key={a.id} className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/knowledge-base/${a.id}`} className="font-medium text-brand hover:underline">{a.title}</Link>
                {!a.published ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-600/25">Draft</span> : null}
              </div>
              <p className="mt-1 text-slate-700">{a.snippet}</p>
              <p className="mt-1 text-xs text-slate-600">Updated {when(a.updatedAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
