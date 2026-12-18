// Run ONCE per database, as the owner role:
//   node --env-file=.env.neon db/neon-setup.mjs
//
// Why this exists: the default Neon role (neondb_owner) can bypass row-level security, so an app that
// connected as it would silently ignore every tenant-isolation policy. This script creates a separate,
// limited login role for the app and checks that it really is subject to the policies.
//
// Needs in the environment: MIGRATE_URL (owner, direct connection) and APP_DB_PASSWORD (a long random string).
// Optional: APP_DB_ROLE (default helpdesk_app). Safe to run again: it only resets the password.
import pg from "pg";

import { adminConfig, identifier, schema } from "./connection.mjs";

const role = identifier(process.env.APP_DB_ROLE || "helpdesk_app", "APP_DB_ROLE");
const password = process.env.APP_DB_PASSWORD ?? "";
if (!process.env.MIGRATE_URL) throw new Error("Set MIGRATE_URL to the owner connection string.");
if (!/^[A-Za-z0-9]{20,}$/.test(password)) throw new Error("APP_DB_PASSWORD must be at least 20 letters and digits (no symbols, so it is safe inside a URL).");

const client = new pg.Client(adminConfig());
await client.connect();

try {
  const exists = (await client.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [role])).rowCount;
  const secret = client.escapeLiteral(password);

  // Neon's owner role may not restate SUPERUSER or BYPASSRLS on an existing role, so only the password changes then.
  await client.query(exists ? `ALTER ROLE ${role} PASSWORD ${secret}` : `CREATE ROLE ${role} LOGIN PASSWORD ${secret} NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`);
  await client.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
  // A pooled (PgBouncer) connection ignores startup options, so the schema is set as the role's default.
  await client.query(`ALTER ROLE ${role} SET search_path TO ${schema}`);

  const check = (await client.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = $1", [role])).rows[0];
  if (check.rolsuper || check.rolbypassrls) throw new Error(`${role} can bypass row-level security. Do not use it for the app.`);

  console.log(`${exists ? "Updated" : "Created"} role ${role} (cannot bypass row-level security, search_path = ${schema}).`);
  console.log("Next: run migrate with APP_DB_ROLE set, then build the app's DATABASE_URL from this role and its password.");
} finally {
  await client.end();
}
