import { useLocation } from "react-router";

const planned: Record<string, { title: string; summary: string; items: string[] }> = {
  "/knowledge-base": { title: "Knowledge base", summary: "Searchable help articles and FAQs that requesters can read before they open a ticket.", items: ["Article editor with draft and published states", "Search across titles and bodies", "Suggested articles while writing a ticket"] },
  "/reports": { title: "Reports", summary: "Measures of how well the team is responding.", items: ["First-response and resolution time", "Ticket volume over time", "Agent workload", "SLA compliance"] },
  "/teams": { title: "Teams", summary: "Group agents and route tickets to the right people.", items: ["Create teams and add members", "Default assignee per team", "Categories mapped to teams"] },
  "/settings": { title: "Workspace settings", summary: "Controls for workspace administrators.", items: ["Branding and logo", "Members and invitations", "Ticket categories and workflow", "Notification preferences"] },
  "/billing": { title: "Billing", summary: "Plan, usage and invoices for the workspace.", items: ["Monthly and annual plans with a trial", "Usage limits such as agent seats", "Cancellation and billing status"] },
};

export default function Planned() {
  const { pathname } = useLocation();
  const page = planned[pathname];

  if (!page) return <h1 className="text-xl font-semibold">Page not found</h1>;

  return (
    <div className="max-w-xl space-y-3">
      <h1 className="text-xl font-semibold">{page.title}</h1>
      <p className="text-sm text-amber-900">Planned. This page is not built yet.</p>
      <p className="text-sm text-slate-700">{page.summary}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
        {page.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
