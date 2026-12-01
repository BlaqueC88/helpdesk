# Helpdesk (milestone 1: interface prototype)

A multi-tenant helpdesk SaaS. This first milestone is a clickable prototype with **sample data only**. There is no sign-in, no database and no payments, and the pages say so.

## What exists

- App shell with role-aware navigation (desktop sidebar, mobile top bar)
- Dashboard, ticket list (search and status filter), ticket detail with public replies and internal notes
- Planned-page placeholders for Knowledge base, Reports, Teams, Settings and Billing, clearly marked as not built

## What does not exist

Authentication, tenants, persistence, replies, attachments, subscriptions, reports. See `docs/ARCHITECTURE.md` for the plan and `docs/schema.sql` for the proposed data model (not applied).

## Run it

```bash
npm install
npm run dev
```

To save data on a phone, copy `client/package-lock.json` from Wosa into this folder first, then run `npm install --offline`. If npm says something is missing from the cache, run `npm install --prefer-offline`.

Check types with `npm run typecheck`. This project was written without being able to install or run it, so run that first and send me any errors.

## Milestone 2 (added)

Real: workspace sign-up, sign-in, sign-out, sessions stored in Postgres, roles checked on the server, tenant isolation in the database (row-level security), plan entitlements with monthly usage limits, and an AI reply suggester (`docs/AI.md`).

Still sample data: tickets, replies and counts. Saving them is milestone 3.

Not built yet: invitations, password recovery, sign-in rate limiting, workspace switching.

Setup: see `docs/MERGING.md`.

## Milestone 3 (added)

Real: tickets saved per workspace with their own numbering (#1, #2, ...), new-ticket form, search and status filter, public replies, internal notes, status, priority and assignee changes, a live dashboard, and an AI suggester that reads the real thread (public messages only). A new database rule stops a requester from reading or writing on someone else's ticket, and `npm run isolation-check` now proves it.

Setup after unzipping over milestone 2: `npm run migrate` (applies `002_tickets.sql`), then `npm run isolation-check`, `npm run typecheck`, `npm run dev`.

Not built yet: attachments (they need file storage), invitations (so requester screens can only be tried through the isolation check for now), teams and categories, email notifications, password recovery, subscriptions, reports.

## Milestone 4 (added)

Real: invitations (a one-time link, a 7-day expiry, only a hash stored), a members page with role changes (a workspace always keeps one admin) and seat limits from the plan, teams, categories with a default team, category and team on tickets, workspace name and brand colour (a set of accessible presets), a plan and usage panel, and a favicon. Teams and categories are protected by row-level security, and `npm run isolation-check` now runs eleven checks.

Setup after unzipping over milestone 3: `npm run migrate` (applies `003_workspace.sql`), then `npm run isolation-check`, `npm run typecheck`, `npm run dev`. No new packages.

Not built yet: email sending (invite links are copied by hand), inviting an existing account into a second workspace, removing a member, password recovery, sign-in rate limiting, attachments, notification and workflow settings, subscriptions, reports, knowledge base.

## Milestone 5 (added)

Real: a searchable knowledge base (Postgres full-text search; drafts hidden from requesters by the database), help-article suggestions while a requester types a new ticket, and a reports page: tickets per day, first-response and resolution times (median and average), SLA compliance against targets per priority, and agent workload. `npm run seed-demo` creates a demo workspace with 30 days of sample activity (`admin@acme-demo.test`, password in the script output).

Setup after unzipping over milestone 4: `npm run migrate` (applies `004_reports_kb.sql`), `npm run isolation-check` (now fourteen checks), `npm run typecheck`, then `npm run seed-demo` and `npm run dev`.

Not built yet: per-workspace SLA targets and business hours, article categories and attachments, scheduled report emails, subscriptions and billing, email sending, password recovery, sign-in rate limiting.
