import { pool } from "./db";

// Plans are data. Pages and actions ask here instead of checking plan names.
export async function getEntitlement(tenantId: string, key: string): Promise<unknown> {
  const { rows } = await pool.query(
    `SELECT e.value
     FROM subscriptions s
     JOIN plan_entitlements e ON e.plan_id = s.plan_id
     WHERE s.tenant_id = $1 AND e.key = $2 AND s.status IN ('trialing', 'active')`,
    [tenantId, key]
  );

  return rows[0]?.value ?? null;
}

// Counts one use against a monthly limit. Returns false when the limit is already reached.
export async function consumeMonthly(tenantId: string, key: string, limit: number): Promise<boolean> {
  if (limit <= 0) return false;

  const { rowCount } = await pool.query(
    `INSERT INTO usage_counters (tenant_id, key, period, count)
     VALUES ($1, $2, date_trunc('month', NOW())::date, 1)
     ON CONFLICT (tenant_id, key, period)
     DO UPDATE SET count = usage_counters.count + 1
     WHERE usage_counters.count < $3`,
    [tenantId, key, limit]
  );

  return (rowCount ?? 0) > 0;
}
