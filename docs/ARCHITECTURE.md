# Architecture proposal

Status: proposal. Milestone 1 (this project) builds the interface prototype only. None of the server parts below exist yet.

## 1. Stack

- **One full-stack application:** React Router (framework mode, server-rendered), TypeScript, Tailwind CSS. Server code lives in loaders and actions under `app/.server/`, which never reaches the browser.
- **PostgreSQL** with plain SQL migrations, using `pg`. Wosa's numbered-migration runner carries over unchanged.
- **Sessions:** a random session id in an HttpOnly, Secure, SameSite=Lax cookie, with session rows in Postgres. Passwords hashed with bcrypt (cost 12, as in Wosa). Invitation and password-reset tokens are stored hashed, with an expiry.
- **Validation:** one schema library at every server boundary.
- **Why one app and not Wosa's separate Express API:** authorization sits next to each route, there are no CORS or cross-site cookie problems, and there is one thing to deploy. The cost is that Wosa's Express routes must be re-expressed as loaders and actions. The logic (pool, migrations, sessions, validators, status rules) carries over.

## 2. Tenant isolation, in three layers

1. **One data-access helper.** Every query runs inside a transaction that first sets `app.tenant_id`, `app.user_id` and `app.role`.
2. **PostgreSQL row-level security** on every tenant table, reading those settings. The app connects as a non-owner role and tables use FORCE ROW LEVEL SECURITY, so a forgotten WHERE clause returns nothing instead of leaking. Missing settings deny access.
3. **Composite foreign keys** `(tenant_id, id)`, so a ticket cannot reference another tenant's user, team or category.

Private notes: `ticket_messages.kind = 'internal'` rows are excluded by policy for requesters, in addition to the query.
Platform administrators (`users.is_platform_admin`) use a separate area and database role, never the tenant request path.

## 3. Roles

Roles per tenant live in `memberships.role`: workspace_admin, support_manager, support_agent, requester. The platform administrator is a flag on the user. All permission decisions go through one function, `can(role, action)`, never scattered checks.

| Area | Admin | Manager | Agent | Requester |
|---|---|---|---|---|
| Own tickets | yes | yes | yes | yes |
| All tenant tickets | yes | yes | yes | no |
| Internal notes | yes | yes | yes | no |
| Assign and reassign | yes | yes | own team | no |
| Teams, categories | yes | yes | no | no |
| Members, branding, billing | yes | no | no | no |

## 3b. Entities

See `schema.sql`: plans, plan_entitlements, tenants, subscriptions, users, memberships, invitations, teams, categories, tenant_counters, tickets, ticket_messages, attachments, kb_articles. Still to add: sessions, password_resets, audit_log, SLA policies, usage counters.

## 4. Subscriptions and entitlements

Plans carry entitlements as data (`plan_entitlements`). One server helper answers "does this tenant have feature X, and what is its limit?". The interface asks through the same helper, so no plan names appear in page code. A billing provider webhook updates `subscriptions`; the provider is still to be chosen.

## 5. External services

None are needed for milestone 1. Later:

- Email delivery (invitations, password reset, notifications)
- Object storage for attachments (S3-compatible)
- A billing provider that supports recurring subscriptions in your currency. Check this before choosing.
- Hosting: a Node host plus managed PostgreSQL, behind HTTPS (required for Secure cookies)

## 6. Milestones

1. Prototype (this project): shell, design tokens, routes, sample data
2. Database, tenants, sign-up and sign-in, invitations, roles enforced on the server
3. Tickets saved: numbering, replies, internal notes, attachments
4. Live dashboard, teams, categories, workspace settings
5. Subscriptions and entitlements
6. Knowledge base, reporting, SLA

## 7. What was mock in milestone 1 (historical; see the README for current status)

| Real | Mock |
|---|---|
| Layout, navigation, design tokens, responsive behaviour, routes | All tickets, people, counts and activity (`app/lib/data.ts`) |
| Status and priority badges, empty states | The role switcher (it only changes the screen) |
| | Search and filter (they run on sample data in the browser) |
| | Reply box (disabled) |

## 8. Merging with Wosa

Reusable almost as is: `db/migrate.js`, `db/pool.js`, session and password logic, validation, the status-transition pattern from orders. Not reusable as is: the Express routes and the separate-origin cookie setup. Copy files across deliberately, one module at a time, and keep Wosa's repository untouched.

## 9. Decisions to confirm before milestone 2

1. Shared schema with row-level security (recommended) versus a schema or database per tenant.
2. Billing provider.
3. Where attachments are stored.
4. Email provider.
