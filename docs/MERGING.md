# Applying milestone 2 to milestone 1

You have two zips. `helpdesk-milestone-2-full.zip` is the complete project, the easiest route. `helpdesk-milestone-2-overlay.zip` holds only new and changed files, for dropping onto your milestone 1 folder.

## Overlay steps

1. Save milestone 1: `git init` if needed, then `git add -A && git commit -m "Milestone 1"`.
2. In the folder that **contains** `helpdesk/`, run `unzip -o ~/storage/downloads/helpdesk-milestone-2-overlay.zip`. The `-o` overwrites without asking.
3. Review what changed: `git status --short`.
   - **Replaced:** `package.json`, `README.md`, `.env.example`, `app/routes.ts`, `app/routes/shell.tsx`, `app/routes/ticket.tsx`
   - **New:** `app/.server/*`, `app/routes/auth.*.tsx`, `db/*`, `docs/AI.md`, `docs/MERGING.md`
4. `npm install --prefer-offline`. It adds `pg`, `bcryptjs` and `zod` (likely already in your npm cache from Wosa) and `@types/pg` (a small download).
5. `cp .env.example .env` and fill it in. Generate `SESSION_SECRET` with the command in the file.
6. `npm run migrate`, then `npm run isolation-check`, then `npm run typecheck`, then `npm run dev`.

## Checks

- `isolation-check` prints PASS lines and leaves no data behind. If the first checks FAIL, your database user bypasses row-level security (for example a superuser).
- Create a workspace at `/auth/signup`, sign out, sign in again.
- Open a ticket and press "Suggest a reply". It gives a mock draft until you add `ANTHROPIC_API_KEY`.

## What came from Wosa

| Wosa | Helpdesk |
|---|---|
| Express routes and controllers | Loaders and actions in `app/routes` |
| express-session and connect-pg-simple | `sessions` table with a hashed token, `app/.server/auth.ts` |
| bcryptjs | Same package |
| Joi and `validateBody` | zod schemas |
| `db/pool.js` and `db/migrate.js` | `app/.server/db.ts` and `db/migrate.mjs` |
| `requireAuth` and `requireRole` | `requireMember` and `can()` |
| helmet, CORS, rate limiting | CORS is not needed (one app). Security headers and rate limiting come next |
| Payfast | Later, for subscriptions |

Keep Wosa and this app as separate repositories. They can share one Postgres because this app uses its own schema (`DB_SCHEMA=helpdesk`). Do not copy Wosa's `.env`.
