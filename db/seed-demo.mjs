// Creates a demo workspace with 30 days of realistic tickets, replies and help articles,
// so the dashboard, reports and screenshots have something to show.
// Run with: npm run seed-demo   (safe to run twice; it will not duplicate the demo workspace)
import bcrypt from "bcryptjs";
import pg from "pg";

const schema = process.env.DB_SCHEMA || "helpdesk";
const pool = new pg.Pool({
  database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD || undefined,
  host: process.env.DB_SOCKET_DIR || process.env.DB_HOST || "localhost", port: Number(process.env.DB_PORT ?? 5432),
  options: `-c search_path=${schema}`,
});

const PASSWORD = "DemoPass!2026";
const DOMAIN = "acme-demo.test";
const MIN = 60_000;
const targets = { urgent: [60, 240], high: [240, 1440], normal: [480, 4320], low: [1440, 7200] };

let seed = 42;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (a, b) => a + rand() * (b - a);

const people = [
  ["admin", "Maya Mokoena", "workspace_admin"], ["manager", "Daniel Reid", "support_manager"],
  ["agent1", "Sipho Dlamini", "support_agent"], ["agent2", "Aisha Patel", "support_agent"],
  ["priya", "Priya Naidoo", "requester"], ["marcus", "Marcus Webb", "requester"],
  ["lerato", "Lerato Khumalo", "requester"], ["jonas", "Jonas Keller", "requester"],
];
const issues = [
  ["Cannot connect to the office VPN", "The VPN client times out when I connect from home.", "Network"],
  ["Wi-Fi drops in meeting room B", "The connection drops every few minutes during calls.", "Network"],
  ["Shared mailbox access for finance", "I need access to the shared finance mailbox.", "Access"],
  ["Password reset loops back to sign-in", "After resetting my password I am sent back to the sign-in page.", "Access"],
  ["Laptop setup for a new starter", "A new colleague starts on Monday and needs a laptop.", "Hardware"],
  ["Request for a second monitor", "I would like a second monitor for my desk.", "Hardware"],
  ["Invoice PDF fails to generate", "The invoice PDF is blank when I press Download.", "Software"],
  ["Accounting software crashes on export", "The export to spreadsheet closes the program.", "Software"],
  ["Printer on level 2 is offline", "Nobody on level 2 can print.", "Facilities"],
  ["Air conditioning too cold in the south wing", "The south wing is very cold in the mornings.", "Facilities"],
];
const articles = [
  ["Connecting to the office VPN", "Install the VPN client from the software portal, then sign in with your work email.\n\nIf the connection times out, check that you are online and try again after a minute. Still stuck? Open a ticket and mention the error message.", true],
  ["Resetting your password", "Choose Forgot password on the sign-in page and follow the link we send you.\n\nPasswords need at least 10 characters. If the link has expired, request a new one.", true],
  ["Requesting a shared mailbox", "Shared mailboxes are granted by IT. Open a ticket with the mailbox name and your manager's name.\n\nAccess is usually ready within one working day.", true],
  ["Ordering new equipment", "Laptops, monitors and keyboards are ordered through a ticket in the Hardware category.\n\nInclude who the equipment is for and the start date.", true],
  ["Wi-Fi troubleshooting", "Forget the network, reconnect, and restart your device. If it still drops, note the room and the time and open a ticket.", true],
  ["Remote work equipment policy", "Draft. Not ready for requesters yet.", false],
];

const client = await pool.connect();
try {
  await client.query("BEGIN");
  if ((await client.query("SELECT 1 FROM tenants WHERE slug = 'acme-demo'")).rowCount) {
    console.log(`The demo workspace already exists. Sign in as admin@${DOMAIN} (password ${PASSWORD}).`);
    await client.query("ROLLBACK");
    process.exit(0);
  }

  const one = async (sql, params) => (await client.query(sql, params)).rows[0].id;
  const hash = await bcrypt.hash(PASSWORD, 10);
  const tenant = await one("INSERT INTO tenants (slug, name, settings) VALUES ('acme-demo', 'Acme Support (demo)', '{\"brandColor\":\"#4338ca\"}') RETURNING id");
  await client.query("INSERT INTO subscriptions (tenant_id, plan_id, status, billing_interval, trial_ends_at) VALUES ($1, 'trial', 'trialing', 'month', NOW() + INTERVAL '14 days')", [tenant]);

  const user = {};
  for (const [key, name, role] of people) {
    user[key] = await one("INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id", [`${key}@${DOMAIN}`, name, hash]);
    await client.query("INSERT INTO memberships (tenant_id, user_id, role) VALUES ($1, $2, $3)", [tenant, user[key], role]);
  }

  await client.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true), set_config('app.role', 'workspace_admin', true)", [tenant, user.admin]);

  const team = {};
  for (const name of ["IT support", "Finance systems", "Facilities"]) team[name] = await one("INSERT INTO teams (tenant_id, name) VALUES ($1, $2) RETURNING id", [tenant, name]);
  const category = {};
  for (const [name, t] of [["Network", "IT support"], ["Access", "IT support"], ["Hardware", "IT support"], ["Software", "Finance systems"], ["Facilities", "Facilities"]]) {
    category[name] = { id: await one("INSERT INTO categories (tenant_id, name, default_team_id) VALUES ($1, $2, $3) RETURNING id", [tenant, name, team[t]]), team: team[t] };
  }

  const requesters = ["priya", "marcus", "lerato", "jonas"];
  const agents = ["agent1", "agent2", "manager"];
  const now = Date.now();
  const COUNT = 48;

  for (let n = 1; n <= COUNT; n++) {
    const [subject, description, cat] = pick(issues);
    const priority = pick(["low", "normal", "normal", "normal", "high", "high", "urgent"]);
    const [frTarget, resTarget] = targets[priority];
    const created = now - between(2 * 60, 29 * 24 * 60) * MIN;
    const ageDays = (now - created) / (24 * 60 * MIN);
    const assignee = rand() < 0.85 ? pick(agents) : null;

    const frMin = rand() < 0.7 ? between(5, frTarget * 0.9) : between(frTarget * 1.1, frTarget * 3);
    let firstResponse = assignee && created + frMin * MIN < now ? created + frMin * MIN : null;
    const wantsResolved = ageDays > 5 ? rand() < 0.85 : rand() < 0.3;
    const resMin = (frMin + between(20, resTarget * 1.6));
    let resolved = firstResponse && wantsResolved && created + resMin * MIN < now ? created + resMin * MIN : null;
    const status = resolved ? (rand() < 0.5 ? "closed" : "resolved") : firstResponse && rand() < 0.4 ? "pending" : "open";
    const updated = Math.max(created, firstResponse ?? 0, resolved ?? 0);

    const ticket = await one(
      `INSERT INTO tickets (tenant_id, number, subject, description, status, priority, category_id, team_id, requester_id, assignee_id, created_at, updated_at, first_response_at, resolved_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
      [tenant, n, subject, description, status, priority, category[cat].id, category[cat].team, user[pick(requesters)], assignee ? user[assignee] : null,
       new Date(created), new Date(updated), firstResponse ? new Date(firstResponse) : null, resolved ? new Date(resolved) : null]
    );

    const say = (who, kind, at, body) => client.query("INSERT INTO ticket_messages (tenant_id, ticket_id, author_id, kind, body, created_at) VALUES ($1, $2, $3, $4, $5, $6)", [tenant, ticket, user[who], kind, body, new Date(at)]);
    if (firstResponse) {
      await say(assignee, "public", firstResponse, "Thanks for letting us know. We are looking into this and will update you shortly.");
      if (rand() < 0.4) await say(assignee, "internal", firstResponse + 4 * MIN, "Checked the logs. Looks like the same cause as last week.");
    }
    if (resolved) await say(assignee, "public", resolved, "This is now fixed. Let us know if it comes back.");
  }
  await client.query("UPDATE tenant_counters SET next_ticket_number = $2 WHERE tenant_id = $1", [tenant, COUNT + 1]);

  for (const [title, body, published] of articles) {
    await client.query("INSERT INTO kb_articles (tenant_id, title, body, published, created_by) VALUES ($1, $2, $3, $4, $5)", [tenant, title, body, published, user.admin]);
  }

  await client.query("COMMIT");
  console.log(`Demo workspace created with ${COUNT} tickets and ${articles.length} articles.\nSign in as one of these (password for all: ${PASSWORD}):`);
  for (const [key, name, role] of people) console.log(`  ${key}@${DOMAIN}  ${role}  (${name})`);
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
