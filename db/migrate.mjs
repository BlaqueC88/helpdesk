// Run with: npm run migrate   (loads .env). Everything lives in its own schema.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const schema = process.env.DB_SCHEMA || "helpdesk";
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error("DB_SCHEMA must be lowercase letters, digits and underscores.");

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
const pool = new pg.Pool({
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD || undefined,
  host: process.env.DB_SOCKET_DIR || process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  options: `-c search_path=${schema}`,
});

try {
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
  await pool.query("CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
  const done = new Set((await pool.query("SELECT filename FROM schema_migrations")).rows.map((r) => r.filename));

  for (const file of (await fs.readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(await fs.readFile(path.join(dir, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`Applied: ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  console.log("Migrations up to date.");
} finally {
  await pool.end();
}
