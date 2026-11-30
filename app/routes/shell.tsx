import { Form, NavLink, Outlet, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { BookOpen, ClipboardList, CreditCard, LayoutDashboard, Settings, Ticket, Users } from "lucide-react";

import { requireMember } from "../.server/auth";
import { roleLabels, type Role, type ShellContext } from "../lib/data";

type NavItem = { to: string; label: string; icon: typeof Ticket; roles: Role[] };

const everyone: Role[] = ["admin", "manager", "agent", "requester"];

const nav: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "manager", "agent"] },
  { to: "/tickets", label: "Tickets", icon: Ticket, roles: everyone },
  { to: "/knowledge-base", label: "Knowledge base", icon: BookOpen, roles: everyone },
  { to: "/reports", label: "Reports", icon: ClipboardList, roles: ["admin", "manager"] },
  { to: "/settings", label: "Settings", icon: Settings, roles: ["admin", "manager"] },
  { to: "/billing", label: "Billing", icon: CreditCard, roles: ["admin"] },
];

function NavLinks({ role }: { role: Role }) {
  return (
    <>
      {nav
        .filter((item) => item.roles.includes(role))
        .map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              [
                "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-brand",
                isActive ? "bg-brand-soft text-brand" : "text-slate-600 hover:bg-slate-100",
              ].join(" ")
            }
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </NavLink>
        ))}
    </>
  );
}

const roleMap: Record<string, Role> = {
  workspace_admin: "admin",
  support_manager: "manager",
  support_agent: "agent",
  requester: "requester",
};

export async function loader({ request }: LoaderFunctionArgs) {
  const member = await requireMember(request);

  return {
    member: { name: member.name, tenantName: member.tenantName, role: roleMap[member.role] ?? "requester", brandColor: member.brandColor },
  };
}

export default function Shell() {
  const { member } = useLoaderData<typeof loader>();
  const role = member.role;
  const context: ShellContext = { role };
  const brandStyle = member.brandColor
    ? ({ "--color-brand": member.brandColor, "--color-brand-soft": `color-mix(in srgb, ${member.brandColor} 10%, white)` } as React.CSSProperties)
    : undefined;

  return (
    <div className="min-h-screen md:flex" style={brandStyle}>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <p className="px-3 pb-4 text-lg font-bold tracking-tight">Helpdesk</p>
        <nav aria-label="Main" className="flex flex-col gap-1">
          <NavLinks role={role} />
        </nav>
        <p className="mt-auto px-3 text-xs text-slate-600">{member.tenantName}</p>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <p className="text-sm font-semibold md:hidden">Helpdesk</p>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-slate-700">
              {member.name} <span className="text-slate-600">({roleLabels[role]})</span>
            </span>
            <Form method="post" action="/auth/signout">
              <button className="rounded-md border border-slate-300 px-2 py-1 hover:bg-slate-100">Sign out</button>
            </Form>
          </div>
        </header>

        <nav aria-label="Main (mobile)" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 py-2 md:hidden">
          <NavLinks role={role} />
        </nav>

        <p role="note" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Tickets, replies and notes are saved to your database. Knowledge base, reports, teams, settings and billing are not built yet.
        </p>

        <main className="p-4 md:p-6">
          <Outlet context={context} />
        </main>
      </div>
    </div>
  );
}
