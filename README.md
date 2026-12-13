# Helpdesk

A multi-tenant helpdesk SaaS. Each company gets an isolated workspace where requesters open tickets, agents answer them, and managers see how the team is doing.

I built it as a portfolio project to practise multi-tenant design, authorization and an AI workflow. It was built milestone by milestone (the git tags `milestone-1` to `milestone-5` mark each stage) with AI assistance from Claude. I ran, tested and debugged every step, and I can explain how each part works.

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

Checks: `npm run typecheck` and `npm run isolation-check`.

## Deploy to Vercel and Neon

The app runs on Vercel and keeps its data in a Neon PostgreSQL database, in its own `helpdesk` schema, so it can share a database with other apps.

**The database role matters.** Neon's default role (`neondb_owner`) bypasses row-level security, so an app connected as it would ignore every tenant-isolation policy. The app therefore connects as a separate limited role, and in production it refuses to start as a role that can bypass row-level security. `db/neon-setup.mjs` creates that role, and `npm run isolation-check` proves the policies apply to it.

1. Put the owner's *direct* connection string and a new long random password in a local, git-ignored `.env.neon`:
   ```
   MIGRATE_URL=postgresql://neondb_owner:...@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require
   APP_DB_PASSWORD=<24+ letters and digits>
   APP_DB_ROLE=helpdesk_app
   ```
2. Create the limited role, then the tables and their grants:
   ```bash
   node --env-file=.env.neon db/neon-setup.mjs
   node --env-file=.env.neon db/migrate.mjs
   ```
3. Add `DATABASE_URL` to `.env.neon`: the *pooled* host (it contains `-pooler`) with user `helpdesk_app` and the new password. Then:
   ```bash
   node --env-file=.env.neon db/isolation-check.mjs   # all PASS
   node --env-file=.env.neon db/seed-demo.mjs         # optional demo workspace
   ```
4. In Vercel, import the repo and set `DATABASE_URL` (the same pooled `helpdesk_app` string), `SESSION_SECRET` and optionally `ANTHROPIC_API_KEY`. Do not add the owner's `MIGRATE_URL` to Vercel.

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

## Not built yet

Subscriptions and billing, email sending and password recovery, sign-in rate limiting, attachments, business-hours and per-workspace SLA targets, workspace switching for people in several workspaces, and automated unit tests beyond the isolation check.
