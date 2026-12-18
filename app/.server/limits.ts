import { data } from "react-router";

import { pool } from "./db";
import { clientIp, createLimiter, isDemoEmail, subjectKey, tooManyMessage, type Decision, type Policy, type Store } from "./rate-limit";

// Counters live in PostgreSQL, not in memory: on a serverless host every request may land on a different
// instance, so an in-memory counter would never add up.
const pgStore: Store = {
  async increment(key, windowStart, windowSeconds) {
    const { rows } = await pool.query(
      `INSERT INTO rate_limits (key, window_start, count, expires_at)
       VALUES ($1, to_timestamp($2::double precision), 1, to_timestamp($3::double precision))
       ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`,
      [key, windowStart, windowStart + windowSeconds]
    );

    // Old windows are cleared now and then, so there is no separate cleanup job to run.
    if (Math.random() < 0.02) void pool.query("DELETE FROM rate_limits WHERE expires_at < NOW() - INTERVAL '1 hour'").catch(() => {});

    return Number(rows[0].count);
  },

  async peek(key, windowStart) {
    const { rows } = await pool.query("SELECT count FROM rate_limits WHERE key = $1 AND window_start = to_timestamp($2::double precision)", [key, windowStart]);
    return Number(rows[0]?.count ?? 0);
  },
};

const limiter = createLimiter(pgStore);

// Every limit in one place.
export const policies = {
  signInPerIp: { name: "signin-ip", limit: 30, windowSeconds: 15 * 60 },
  signInFailuresPerEmail: { name: "signin-fail-email", limit: 5, windowSeconds: 15 * 60 },
  signUpPerIp: { name: "signup-ip", limit: 5, windowSeconds: 60 * 60 },
  inviteAcceptPerIp: { name: "invite-ip", limit: 10, windowSeconds: 60 * 60 },
  aiReplyPerUser: { name: "ai-reply-user", limit: 20, windowSeconds: 60 * 60 },
} satisfies Record<string, Policy>;

const ipOf = (request: Request) => subjectKey(clientIp(request.headers));

/** Every sign-in attempt counts against the caller's IP. Failed attempts also count against the email. */
export async function guardSignIn(request: Request, email: string): Promise<Decision> {
  const byIp = await limiter.hit(policies.signInPerIp, ipOf(request));
  if (!byIp.allowed || isDemoEmail(email)) return byIp;

  return limiter.check(policies.signInFailuresPerEmail, subjectKey(email));
}

export async function recordSignInFailure(email: string): Promise<void> {
  if (!isDemoEmail(email)) await limiter.record(policies.signInFailuresPerEmail, subjectKey(email));
}

export const guardSignUp = (request: Request) => limiter.hit(policies.signUpPerIp, ipOf(request));
export const guardInviteAccept = (request: Request) => limiter.hit(policies.inviteAcceptPerIp, ipOf(request));
export const guardAiReply = (userId: string) => limiter.hit(policies.aiReplyPerUser, subjectKey(userId));

/** The same error shape the forms already show, with the right status and a Retry-After header. */
export const tooManyResponse = (decision: Decision) =>
  data({ error: tooManyMessage(decision.retryAfterSeconds) }, { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } });
