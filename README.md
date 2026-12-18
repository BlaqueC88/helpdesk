# Helpdesk

A multi-tenant helpdesk SaaS. Each company gets an isolated workspace where requesters open tickets, agents answer them, and managers see how the team is doing.

I built it as a portfolio project to practise multi-tenant design, authorization and an AI workflow. It was built milestone by milestone (the git tags `milestone-1` to `milestone-5` mark each stage) with AI assistance from Claude. I ran, tested and debugged every step, and I can explain how each part works.

**Live demo:** https://helpdesk-nu-neon.vercel.app. The landing page has one-click sign-in for a requester, a support agent and a support manager. Everything in it is made-up demo data.

![The landing page](docs/screenshots/landing.jpg)

<p>
  <img src="docs/screenshots/dashboard.jpg" width="32%" alt="The manager's dashboard: open tickets, high-priority tickets, agent workload and recent activity">
  <img src="docs/screenshots/reports.jpg" width="32%" alt="Reports: tickets per day, first-response and resolution times, SLA compliance and agent workload">
  <img src="docs/screenshots/tickets.jpg" width="32%" alt="A requester's own tickets, with status, priority and assignee">
</p>

Left to right: the manager's dashboard, the manager's reports, and what a requester sees. Each workspace picks its own brand colour, which is why the demo workspace is indigo while the landing page uses the product's default teal.

## What it does

- **Workspaces and roles:** workspace admin, support manager, support agent and requester, plus invitations by one-time link
- **Tickets:** per-workspace numbering, categories, teams, priorities, assignees, public replies and private internal notes
- **Dashboard and reports:** open and high-priority tickets, agent workload, tickets per day, first-response and resolution times, SLA compliance
- **Knowledge base:** searchable help articles with drafts, and suggested articles while a requester writes a ticket
- **AI reply suggester:** an agent gets an editable draft reply, never sent automatically
- **Workspace settings:** name, brand colour, members, teams, categories, plan limits and usage

## How tenant isolation works

1. Every query for company data runs through one helper (`withTenant`) that tells PostgreSQL which workspace, user and role is asking.
2. Row-level security policies in the database read those settings, so a forgotten `WHERE` clause returns nothing instead of leaking another company's data. Requesters cannot read internal notes, draft articles or other people's tickets, even through a bug in the code.
3. Composite foreign keys stop a record from pointing at another workspace's data.

`npm run isolation-check` builds two fake workspaces, tries to cross the line in fourteen ways, prints PASS or FAIL for each, and leaves no data behind.

## Security notes

- HttpOnly session cookies; only a hash of the session token is stored
- Passwords hashed with bcrypt; sign-in does not reveal whether an email exists
- Every protected action checks sign-in, then permission (one permission table), then plan limits, on the server
- Parameterised SQL and schema validation (zod) at every boundary
- Invitation links are single use, expire after 7 days and are stored as hashes
- Rate limits, counted in PostgreSQL so they work across serverless instances: sign-in attempts per IP and failed sign-ins per email (the shared demo accounts are exempt), sign-ups and invitation acceptances per IP, and AI reply drafts per user. Limits fail open if the counter store is down. Counters hold hashes, never raw IPs or emails.
- Security headers on every response (`vercel.json`): a content security policy that blocks framing, plugins, base-tag injection and scripts from other sites, plus HSTS, nosniff, a referrer policy and a permissions policy. Scripts still allow `'unsafe-inline'` because the framework injects inline hydration scripts; a nonce-based policy is the next step.
- The AI key stays on the server. Only public ticket messages are sent to the model, and emails, phone numbers and card-like numbers are masked first (see `docs/AI.md`)

## Tech stack

React Router (framework mode, server-rendered), TypeScript, Tailwind CSS, PostgreSQL with plain SQL migrations, zod, bcryptjs. No other runtime dependencies.

## Run it locally

You need Node.js 20 or newer and PostgreSQL.

```bash
git clone https://github.com/BlaqueC88/helpdesk.git
cd helpdesk
npm install
cp .env.example .env     # fill in your database details and a long SESSION_SECRET
npm run migrate          # creates the tables in their own schema
npm run seed-demo        # optional: a demo workspace with 30 days of sample activity
npm run dev              # http://localhost:5173
```

The demo workspace uses `admin@acme-demo.test` (workspace admin), `manager@acme-demo.test`, `agent1@acme-demo.test` and `priya@acme-demo.test` (requester). The password for all of them is printed by the seed script. Without an `ANTHROPIC_API_KEY`, the reply suggester returns a clearly labelled mock draft.

Checks: `npm run typecheck`, `npm test` (unit tests for the rate limiter, the permission table, the SLA targets and the security headers) and `npm run isolation-check` (needs a database).

## Deploy to Vercel and Neon

The app runs on Vercel and keeps its data in a Neon PostgreSQL database.

**The database role matters.** Neon's default role (`neondb_owner`) bypasses row-level security, so an app connected as it would ignore every tenant-isolation policy. The app connects as a separate, limited role instead, and in production it refuses to start as a role that can bypass row-level security. `npm run isolation-check` proves the policies apply to that role.

**Hosted tables live in the `public` schema.** Neon's pooled connections do not carry a custom `search_path`, so the hosted setup sets `DB_SCHEMA=public`. Local setups keep the `helpdesk` schema.

One-off setup scripts, run from a machine with the project checked out:

| Script | Runs as | Does |
| --- | --- | --- |
| `db/neon-setup.mjs` | owner, direct connection | Creates the limited `helpdesk_app` role, or resets its password |
| `db/migrate.mjs` | owner, direct connection | Creates the tables and grants the limited role access |
| `db/isolation-check.mjs` | limited role | Runs the 14 isolation checks; all must pass |
| `db/seed-demo.mjs` | limited role | Creates the demo workspace |

They read these environment variables: `MIGRATE_URL` (owner, direct host), `DATABASE_URL` (limited role, pooled host), `APP_DB_ROLE`, `APP_DB_PASSWORD` (letters and digits only) and `DB_SCHEMA=public`. Vercel only needs `DATABASE_URL` and `SESSION_SECRET`, plus `ANTHROPIC_API_KEY` if the AI suggester should call the real model. The owner's `MIGRATE_URL` never goes into Vercel.

## Project layout

```
app/routes/       pages, loaders and actions
app/.server/      server-only code: database, auth, permissions, tickets, reports, AI
app/lib/          shared types and small helpers
db/migrations/    numbered SQL migrations
db/               migration runner, isolation check, demo seed
docs/             architecture, AI workflow, data model
```

## Build history

| Tag | Added |
|---|---|
| `milestone-1` | Interface prototype: layout, design system, routes |
| `milestone-2` | Accounts, sessions, tenant isolation, plan limits, AI reply suggester |
| `milestone-3` | Saved tickets, replies, internal notes, live dashboard |
| `milestone-4` | Invitations, members, teams, categories, workspace branding |
| `milestone-5` | Knowledge base with full-text search, reports and SLA, demo data |
| `milestone-6` | Rate limiting, security headers, automated unit tests |

## Not built yet

Subscriptions and billing, email sending and password recovery, attachments, business-hours and per-workspace SLA targets, workspace switching for people in several workspaces, and browser-level end-to-end tests.
