import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

const sessionSecret = required("SESSION_SECRET");
if (sessionSecret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");

const schema = process.env.DB_SCHEMA || "helpdesk";
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error("DB_SCHEMA must be lowercase letters, digits and underscores.");

// Hosted databases (for example Neon): one DATABASE_URL for the limited app role.
// Local setups (for example Termux): the separate DB_* settings below.
const databaseUrl = process.env.DATABASE_URL || "";
const local = databaseUrl
  ? null
  : {
      name: required("DB_NAME"),
      user: required("DB_USER"),
      password: process.env.DB_PASSWORD || undefined,
      host: process.env.DB_SOCKET_DIR || process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT ?? 5432),
    };

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  sessionSecret,
  db: { url: databaseUrl, local, schema },
  // The key stays on the server. Without it, the app uses a clearly labelled mock draft.
  ai: { apiKey: process.env.ANTHROPIC_API_KEY ?? "", model: process.env.AI_MODEL ?? "claude-haiku-5-5" },
};
