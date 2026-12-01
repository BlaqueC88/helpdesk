import type { LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { suggestArticles } from "../.server/kb";

// A resource route: no page, just JSON for the "might already answer this" box.
export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);
  const q = new URL(request.url).searchParams.get("q") ?? "";

  return { articles: await suggestArticles(member, q) };
}
