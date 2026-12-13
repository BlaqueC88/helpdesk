import pg from "pg";

import { env } from "./env";

const g = globalThis as unknown as { __helpdeskPool?: pg.Pool };

const config: pg.PoolConfig = env.db.local
  ? {
      database: env.db.local.name,
      user: env.db.local.user,
      password: env.db.local.password,
      host: env.db.local.host,
      port: env.db.local.port,
      max: 10,
      options: `-c search_path=${env.db.schema}`,
    }
  : // Hosted: the pooled connection string. The schema comes from the role's default search_path (db/neon-setup.mjs).
    { connectionString: env.db.url, max: 5 };

export const pool = (g.__helpdeskPool ??= new pg.Pool(config));

// Row-level security only protects tenants if the app's role is subject to it. A superuser or a role with
// BYPASSRLS skips every policy, so in production the app refuses to run as one.
let roleChecked = false;

async function assertRlsApplies(client: pg.PoolClient) {
  if (roleChecked) return;

  const { rows } = await client.query("SELECT current_user AS name, (rolsuper OR rolbypassrls) AS bypass FROM pg_roles WHERE rolname = current_user");

  if (rows[0]?.bypass) {
    const message = `Database role "${rows[0].name}" bypasses row-level security. Connect as a limited role (see "Deploy" in the README).`;
    if (env.nodeEnv === "production") throw new Error(message);
    console.warn(`WARNING: ${message}`);
  }

  roleChecked = true;
}

export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();

  try {
    await assertRlsApplies(client);
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export type TenantContext = { tenantId: string; userId: string; role: string };

// The ONLY way to read or write tenant-owned tables. The database's row-level
// security policies read these settings, so a missing WHERE clause cannot leak data.
export function withTenant<T>(ctx: TenantContext, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  return tx(async (client) => {
    await client.query(
      "SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true), set_config('app.role', $3, true)",
      [ctx.tenantId, ctx.userId, ctx.role]
    );

    return fn(client);
  });
}
