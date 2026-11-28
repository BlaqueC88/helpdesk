import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { BookOpen, ClipboardList, CreditCard, LayoutDashboard, Settings, Ticket, Users } from "lucide-react";

import { roleLabels, type Role, type ShellContext } from "../lib/data";

type NavItem = { to: string; label: string; icon: typeof Ticket; roles: Role[] };

const everyone: Role[] = ["admin", "manager", "agent", "requester"];

const nav: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "manager", "agent"] },
  { to: "/tickets", label: "Tickets", icon: Ticket, roles: everyone },
  { to: "/knowledge-base", label: "Knowledge base", icon: BookOpen, roles: everyone },
  { to: "/reports", label: "Reports", icon: ClipboardList, roles: ["admin", "manager"] },
  { to: "/teams", label: "Teams", icon: Users, roles: ["admin", "manager"] },
  { to: "/settings", label: "Settings", icon: Settings, roles: ["admin"] },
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

export default function Shell() {
  const [role, setRole] = useState<Role>("manager");
  const context: ShellContext = { role };

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <p className="px-3 pb-4 text-lg font-bold tracking-tight">Helpdesk</p>
        <nav aria-label="Main" className="flex flex-col gap-1">
          <NavLinks role={role} />
        </nav>
        <p className="mt-auto px-3 text-xs text-slate-600">Acme Co. (sample workspace)</p>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <p className="text-sm font-semibold md:hidden">Helpdesk</p>
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-700">
            Viewing as
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm"
            >
              {(Object.keys(roleLabels) as Role[]).map((key) => (
                <option key={key} value={key}>
                  {roleLabels[key]}
                </option>
              ))}
            </select>
          </label>
        </header>

        <nav aria-label="Main (mobile)" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 py-2 md:hidden">
          <NavLinks role={role} />
        </nav>

        <p role="note" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Prototype with sample data. There is no sign-in, database or real permission check yet, and the role switcher only changes what this screen shows.
        </p>

        <main className="p-4 md:p-6">
          <Outlet context={context} />
        </main>
      </div>
    </div>
  );
}
