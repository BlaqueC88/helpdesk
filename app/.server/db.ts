import pg from "pg";

import { env } from "./env";

const g = globalThis as unknown as { __helpdeskPool?: pg.Pool };

export const pool = (g.__helpdeskPool ??= new pg.Pool({
  database: env.db.name,
  user: env.db.user,
  password: env.db.password,
  host: env.db.host,
  port: env.db.port,
  max: 10,
  options: `-c search_path=${env.db.schema}`,
}));

export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();

  try {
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
