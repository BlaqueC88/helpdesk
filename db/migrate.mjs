// Run with: npm run migrate   (loads .env). Everything lives in its own schema.
//
// On a hosted database (for example Neon) run it as the OWNER role by setting MIGRATE_URL, and set
// APP_DB_ROLE to the limited role the app connects as. It then grants that role access to the tables.
// The app role must NOT be able to bypass row-level security (see db/neon-setup.mjs).
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

import { adminConfig, identifier, schema } from "./connection.mjs";

const appRole = process.env.APP_DB_ROLE ? identifier(process.env.APP_DB_ROLE, "APP_DB_ROLE") : null;
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");

// One direct connection, so the search_path set below stays for every statement.
const client = new pg.Client(adminConfig());
await client.connect();

try {
  await client.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
  await client.query(`SET search_path TO ${schema}`);
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
  const done = new Set((await client.query("SELECT filename FROM schema_migrations")).rows.map((r) => r.filename));

  for (const file of (await fs.readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    try {
      await client.query("BEGIN");
      await client.query(await fs.readFile(path.join(dir, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`Applied: ${file}`);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    }
  }

  if (appRole) {
    // Safe to repeat. Runs after every migration run, so tables added later are covered too.
    await client.query(`GRANT USAGE ON SCHEMA ${schema} TO ${appRole}`);
    await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO ${appRole}`);
    await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ${schema} TO ${appRole}`);
    await client.query(`REVOKE ALL ON ${schema}.schema_migrations FROM ${appRole}`);
    console.log(`Granted table access to ${appRole}.`);
  }

  console.log("Migrations up to date.");
} finally {
  await client.end();
}
