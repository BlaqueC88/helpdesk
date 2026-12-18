import { Form, Link, redirect, type LinksFunction, type LoaderFunctionArgs } from "react-router";

import { getMember } from "../.server/auth";
import { can } from "../.server/permissions";

export const links: LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;800&display=swap" },
];

export function meta() {
  const description = "A multi-tenant help desk. Suggests help articles while people write a ticket, reports on response times, and keeps every company's data separate.";
  return [{ name: "description", content: description }, { property: "og:title", content: "Helpdesk" }, { property: "og:description", content: description }];
}

// Signed-in people skip the landing page.
export async function loader({ request }: LoaderFunctionArgs) {
  const member = await getMember(request);
  if (member) throw redirect(can(member.role, "tickets.view_all") ? "/dashboard" : "/tickets");
  return null;
}

const demo = [
  { email: "priya@acme-demo.test", who: "Requester", note: "Opens a ticket and gets article suggestions." },
  { email: "agent1@acme-demo.test", who: "Support agent", note: "Works the queue and drafts replies." },
  { email: "manager@acme-demo.test", who: "Support manager", note: "Reads the reports and SLA results." },
];
const demoPassword = "DemoPass!2026";

const features = [
  ["Suggests answers while people type", "A requester writing a ticket sees matching help articles before sending it, so some tickets never need to be sent. Draft articles stay hidden from them."],
  ["Shows how the team is doing", "Tickets per day, first-response and resolution times, SLA compliance per priority and each agent's workload, for managers and admins."],
  ["Drafts replies for agents", "An AI suggester writes a reply the agent can edit. Nothing is ever sent automatically."],
  ["Keeps every company's data apart", "Each company gets its own workspace, and the database enforces the separation, not only the code."],
];

const roles = [
  ["Workspace admin", "Everything, including members, plan and billing."],
  ["Support manager", "The dashboard, all tickets, the knowledge base and reports."],
  ["Support agent", "Answers tickets and writes knowledge base articles."],
  ["Requester", "Opens tickets and reads published articles. Cannot see internal notes, drafts or other people's tickets."],
];

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f4f6f5] font-display text-[#10211f]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link to="/" className={`flex items-center gap-2 text-lg font-extrabold tracking-tight ${focus}`}>
          <img src="/favicon.svg" alt="" className="size-7" />
          Helpdesk
        </Link>
        <nav className="flex items-center gap-5 text-sm font-medium">
          <Link to="/auth/signin" className={`hover:underline ${focus}`}>Sign in</Link>
          <Link to="/auth/signup" className={`rounded-md bg-brand px-3.5 py-2 text-white ${focus}`}>Create a workspace</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-14 pt-8 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-14">
          <div>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">Answers before the ticket is sent.</h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-slate-700">
              Helpdesk is a shared inbox for support teams. While someone writes a ticket, it suggests the help articles that may already answer it. Each company keeps its own workspace.
            </p>
            <div className="mt-7 flex flex-wrap gap-3 text-sm font-medium">
              <Link to="/auth/signup" className={`rounded-md bg-brand px-5 py-2.5 text-white ${focus}`}>Create a workspace</Link>
              <a href="#demo" className={`rounded-md border border-slate-400 px-5 py-2.5 hover:bg-white ${focus}`}>Try the demo</a>
            </div>
          </div>

          <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-sm sm:p-6" aria-label="Example of the new ticket screen">
            <p className="text-sm font-semibold">New ticket</p>
            <p className="mt-4 text-sm text-slate-700">Subject</p>
            <div className="mt-1 rounded-md border border-slate-400 px-3 py-2 text-sm">
              vpn conn<span className="ml-px inline-block h-4 w-px translate-y-0.5 bg-slate-900" />
            </div>
            <div className="mt-3 rounded-md border border-amber-400 bg-amber-50 p-4">
              <p className="text-sm font-semibold text-amber-950">These articles may already answer this</p>
              <p className="mt-2 text-sm font-medium text-brand">Connecting to the office VPN</p>
              <p className="mt-1 text-sm leading-relaxed text-amber-950">If the connection times out, check that you are online and try again after a minute.</p>
            </div>
            <p className="mt-4 text-sm text-slate-700">Describe the problem</p>
            <div className="mt-1 h-16 rounded-md border border-slate-300" />
            <div className="mt-4 inline-block rounded-md bg-slate-200 px-4 py-2 text-sm font-medium text-slate-600">Create ticket</div>
          </div>
        </section>

        <section id="demo" className="border-y border-slate-300 bg-white">
          <div className="mx-auto max-w-6xl px-5 py-10">
            <h2 className="text-2xl font-extrabold tracking-tight">Look around the demo workspace</h2>
            <p className="mt-2 text-slate-700">Pick a person on the team. Everything in it is made-up demo data.</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {demo.map((d) => (
                <Form key={d.email} method="post" action="/auth/signin" className="flex flex-col justify-between rounded-lg border border-slate-300 p-4">
                  <input type="hidden" name="email" value={d.email} />
                  <input type="hidden" name="password" value={demoPassword} />
                  <div>
                    <p className="font-semibold">{d.who}</p>
                    <p className="mt-1 text-sm text-slate-700">{d.note}</p>
                  </div>
                  <button className={`mt-4 w-full rounded-md bg-brand px-3 py-2 text-sm font-medium text-white ${focus}`}>Sign in as {d.who.toLowerCase()}</button>
                </Form>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="text-2xl font-extrabold tracking-tight">What it does</h2>
          <dl className="mt-6 border-t border-slate-300">
            {features.map(([title, text]) => (
              <div key={title} className="grid gap-1 border-b border-slate-300 py-5 md:grid-cols-[1fr_1.6fr] md:gap-10">
                <dt className="font-semibold">{title}</dt>
                <dd className="max-w-xl leading-relaxed text-slate-700">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-[#0c2f2c] text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
            <div>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight">One company can never see another's tickets.</h2>
              <p className="mt-4 max-w-md leading-relaxed text-slate-200">
                Every query runs through a database policy tied to the signed-in workspace and role. A forgotten filter in the code returns nothing instead of leaking data. A built-in check tries to cross that line in 14 ways and reports PASS or FAIL for each.
              </p>
            </div>
            <dl className="divide-y divide-white/20 border-y border-white/20">
              {roles.map(([role, access]) => (
                <div key={role} className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
                  <dt className="font-semibold">{role}</dt>
                  <dd className="text-slate-200">{access}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-5 py-8 text-sm text-slate-700">
        A portfolio project, built and tested one milestone at a time. Demo data only.
      </footer>
    </div>
  );
}
