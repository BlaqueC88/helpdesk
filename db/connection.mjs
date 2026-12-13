// One place that decides how the database scripts connect.
//
//   DATABASE_URL  the APP role: subject to row-level security. Used by the app, seed-demo and isolation-check.
//   MIGRATE_URL   the OWNER role: creates tables, roles and grants. Used only by migrate and neon-setup.
//
// Without those, the older DB_NAME / DB_USER / DB_PASSWORD / DB_HOST / DB_PORT / DB_SOCKET_DIR settings are used,
// which is how local setups (for example Termux) connect.
export const schema = process.env.DB_SCHEMA || "helpdesk";
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error("DB_SCHEMA must be lowercase letters, digits and underscores.");

export const identifier = (name, label) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`${label} must be lowercase letters, digits and underscores.`);
  return name;
};

const local = () => ({
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD || undefined,
  host: process.env.DB_SOCKET_DIR || process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT ?? 5432),
  options: `-c search_path=${schema}`,
});

export const appConfig = () => (process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : local());
export const adminConfig = () => (process.env.MIGRATE_URL ? { connectionString: process.env.MIGRATE_URL } : local());
