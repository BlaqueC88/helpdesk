// Proves tenant isolation in the DATABASE, using the same settings the app sets per request.
// Everything runs in one transaction that is rolled back, so no data is left behind.
import pg from "pg";

import { appConfig } from "./connection.mjs";

const pool = new pg.Pool(appConfig());

const client = await pool.connect();

// The checks mean nothing if the role can bypass row-level security, so stop early and say why.
const me = (await client.query("SELECT current_user AS name, (rolsuper OR rolbypassrls) AS bypass FROM pg_roles WHERE rolname = current_user")).rows[0];
if (me.bypass) {
  console.log(`FAIL  connected as "${me.name}", which bypasses row-level security. Connect as the limited app role (DATABASE_URL) instead.`);
  client.release();
  await pool.end();
  process.exit(1);
}

let failed = 0;
const check = (name, ok) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); };

const as = async (ctx, sql, params = []) => {
  await client.query(
    "SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true), set_config('app.role', $3, true)",
    [ctx.tenant ?? "", ctx.user ?? "", ctx.role ?? ""]
  );
  return client.query(sql, params);
};
const count = async (ctx, sql) => Number((await as(ctx, sql)).rows[0].n);
const id = async (sql, params) => (await client.query(sql, params)).rows[0].id;

try {
  await client.query("BEGIN");
  const tag = Math.random().toString(36).slice(2, 8);
  const tenant = (n) => id("INSERT INTO tenants (slug, name) VALUES ($1, $1) RETURNING id", [`check-${n}-${tag}`]);
  const user = (n) => id("INSERT INTO users (email, name, password_hash) VALUES ($1, $2, 'x') RETURNING id", [`${n}-${tag}@example.test`, n]);
  const join = (t, u, role) => client.query("INSERT INTO memberships (tenant_id, user_id, role) VALUES ($1, $2, $3)", [t, u, role]);

  const [tA, tB] = [await tenant("a"), await tenant("b")];
  const [agentA, reqA1, reqA2, agentB] = [await user("agentA"), await user("reqA1"), await user("reqA2"), await user("agentB")];
  await join(tA, agentA, "support_agent"); await join(tA, reqA1, "requester"); await join(tA, reqA2, "requester"); await join(tB, agentB, "support_agent");

  const A = { tenant: tA, user: agentA, role: "support_agent" };
  const B = { tenant: tB, user: agentB, role: "support_agent" };
  const R1 = { tenant: tA, user: reqA1, role: "requester" };

  const ticket = (ctx, n, requester) => as(ctx, "INSERT INTO tickets (tenant_id, number, subject, description, requester_id) VALUES ($1, $2, 's', 'd', $3) RETURNING id", [ctx.tenant, n, requester]).then((r) => r.rows[0].id);
  const t1 = await ticket(A, 1, reqA1);
  const t2 = await ticket(A, 2, reqA2);
  await ticket(B, 1, agentB);
  await as(A, "INSERT INTO teams (tenant_id, name) VALUES ($1, 'Support')", [tA]);
  await as(B, "INSERT INTO teams (tenant_id, name) VALUES ($1, 'Support')", [tB]);
  await as(A, "INSERT INTO kb_articles (tenant_id, title, body, published) VALUES ($1, 'Published', 'public body text', TRUE), ($1, 'Draft', 'draft body text', FALSE)", [tA]);
  await as(B, "INSERT INTO kb_articles (tenant_id, title, body, published) VALUES ($1, 'B article', 'b body text here', TRUE)", [tB]);
  await as(A, "INSERT INTO ticket_messages (tenant_id, ticket_id, author_id, kind, body) VALUES ($1, $2, $3, 'public', 'hello')", [tA, t1, agentA]);
  await as(A, "INSERT INTO ticket_messages (tenant_id, ticket_id, author_id, kind, body) VALUES ($1, $2, $3, 'internal', 'private')", [tA, t1, agentA]);
  await as(A, "INSERT INTO ticket_messages (tenant_id, ticket_id, author_id, kind, body) VALUES ($1, $2, $3, 'public', 'on the other requester ticket')", [tA, t2, agentA]);

  const n = "SELECT COUNT(*) AS n FROM tickets";
  check("tenant A sees only its own 2 tickets", (await count(A, n)) === 2);
  check("tenant B sees only its own 1 ticket", (await count(B, n)) === 1);
  check("no tenant context sees nothing", (await count({}, n)) === 0);
  check("a requester sees only their own ticket", (await count(R1, n)) === 1);
  check("a requester sees the public message", (await count(R1, "SELECT COUNT(*) AS n FROM ticket_messages WHERE kind = 'public'")) === 1);
  check("a requester cannot see internal notes", (await count(R1, "SELECT COUNT(*) AS n FROM ticket_messages WHERE kind = 'internal'")) === 0);
  check("an agent sees internal notes", (await count(A, "SELECT COUNT(*) AS n FROM ticket_messages WHERE kind = 'internal'")) === 1);

  await client.query("SAVEPOINT wrong_tenant");
  let blocked = false;
  try { await ticket(A, 99, agentA).then(() => as(A, "INSERT INTO tickets (tenant_id, number, subject, description, requester_id) VALUES ($1, 3, 's', 'd', $2)", [tB, agentB])); }
  catch { blocked = true; }
  await client.query("ROLLBACK TO wrong_tenant");
  check("tenant A cannot write into tenant B", blocked);

  await client.query("SAVEPOINT other_ticket");
  let blockedMessage = false;
  try { await as(R1, "INSERT INTO ticket_messages (tenant_id, ticket_id, author_id, kind, body) VALUES ($1, $2, $3, 'public', 'sneaky')", [tA, t2, reqA1]); }
  catch { blockedMessage = true; }
  await client.query("ROLLBACK TO other_ticket");
  check("a requester cannot write on someone else's ticket", blockedMessage);
  check("each workspace sees only its own teams", (await count(A, "SELECT COUNT(*) AS n FROM teams")) === 1 && (await count(B, "SELECT COUNT(*) AS n FROM teams")) === 1);
  check("no workspace context sees no teams", (await count({}, "SELECT COUNT(*) AS n FROM teams")) === 0);
  check("a requester sees only published articles", (await count(R1, "SELECT COUNT(*) AS n FROM kb_articles")) === 1);
  check("staff see draft articles too", (await count(A, "SELECT COUNT(*) AS n FROM kb_articles")) === 2);
  check("a workspace sees only its own articles", (await count(B, "SELECT COUNT(*) AS n FROM kb_articles")) === 1);
} finally {
  await client.query("ROLLBACK").catch(() => {});
  client.release();
  await pool.end();
}

if (failed) console.log(`\n${failed} check(s) FAILED. If the first checks fail, your database user may bypass row-level security (for example a superuser).`);
else console.log("\nAll isolation checks passed. Nothing was saved.");
process.exit(failed ? 1 : 0);
