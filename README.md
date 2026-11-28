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
