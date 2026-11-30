import { NavLink, Outlet, redirect, useLoaderData, type LoaderFunctionArgs } from "react-router";

import { requireMember } from "../.server/auth";
import { can } from "../.server/permissions";

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  const tabs = [
    can(member.role, "settings.manage") && { to: "/settings", label: "Workspace", end: true },
    can(member.role, "members.manage") && { to: "/settings/members", label: "Members", end: false },
    can(member.role, "teams.manage") && { to: "/settings/teams", label: "Teams", end: false },
    can(member.role, "categories.manage") && { to: "/settings/categories", label: "Categories", end: false },
  ].filter((tab): tab is { to: string; label: string; end: boolean } => Boolean(tab));

  if (tabs.length === 0) throw redirect("/");

  return { tabs };
}

export default function Settings() {
  const { tabs } = useLoaderData<typeof loader>();

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Settings</h1>

      <nav aria-label="Settings" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `shrink-0 border-b-2 px-3 py-2 text-sm font-medium ${isActive ? "border-brand text-brand" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  );
}
