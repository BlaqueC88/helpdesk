import { redirect, type ActionFunctionArgs } from "react-router";

import { signOut } from "../.server/auth";

export async function action({ request }: ActionFunctionArgs) {
  return redirect("/auth/signin", { headers: { "Set-Cookie": await signOut(request) } });
}

export function loader() {
  return redirect("/");
}
