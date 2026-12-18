import { createHash } from "node:crypto";

// Pure rate-limiting logic with no database import, so it can be unit tested. The database-backed store
// and the actual policies live in limits.ts.
//
// Fixed windows: a counter per (key, window). Simple and cheap. Its known weakness is that someone can use
// the end of one window and the start of the next, so the real burst limit is up to twice the stated one.

export type Store = {
  /** Adds one to the counter for this key and window and returns the new count. */
  increment(key: string, windowStart: number, windowSeconds: number): Promise<number>;
  /** Reads the counter without changing it. */
  peek(key: string, windowStart: number): Promise<number>;
};

export type Policy = { name: string; limit: number; windowSeconds: number };
export type Decision = { allowed: boolean; remaining: number; retryAfterSeconds: number };

export const DEMO_EMAIL_DOMAIN = "@acme-demo.test";

// The demo accounts have a public password and are shared by every visitor, so failed attempts on them
// must not lock them out for everyone.
export const isDemoEmail = (email: string) => email.trim().toLowerCase().endsWith(DEMO_EMAIL_DOMAIN);

/** Counters hold a hash, never the raw IP address, email or id. */
export const subjectKey = (value: string) => createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);

/**
 * The caller's address. On Vercel the platform sets x-forwarded-for itself, so its first entry can be
 * trusted. Anywhere else, a client could send its own header, so do not rely on this without a trusted proxy.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

export const windowStartOf = (nowMs: number, windowSeconds: number) => Math.floor(nowMs / 1000 / windowSeconds) * windowSeconds;

export const tooManyMessage = (retryAfterSeconds: number) => {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
};

export function createLimiter(store: Store, now: () => number = Date.now) {
  const describe = (policy: Policy, start: number, count: number, allowed: boolean): Decision => ({
    allowed,
    remaining: Math.max(0, policy.limit - count),
    retryAfterSeconds: Math.max(1, start + policy.windowSeconds - Math.floor(now() / 1000)),
  });
  const open = (policy: Policy): Decision => ({ allowed: true, remaining: policy.limit, retryAfterSeconds: 0 });

  // If the counter store fails, requests are allowed (and the error is logged) rather than locking everyone out.
  const safely = async <T>(policy: Policy, fallback: T, work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      console.error(`Rate limiter store failed for "${policy.name}":`, error);
      return fallback;
    }
  };

  return {
    /** Counts this request, then says whether it is within the limit. */
    async hit(policy: Policy, subject: string): Promise<Decision> {
      const start = windowStartOf(now(), policy.windowSeconds);
      return safely(policy, open(policy), async () => {
        const count = await store.increment(`${policy.name}:${subject}`, start, policy.windowSeconds);
        return describe(policy, start, count, count <= policy.limit);
      });
    },

    /** Says whether the limit has already been reached, without counting. Pair it with record(). */
    async check(policy: Policy, subject: string): Promise<Decision> {
      const start = windowStartOf(now(), policy.windowSeconds);
      return safely(policy, open(policy), async () => {
        const count = await store.peek(`${policy.name}:${subject}`, start);
        return describe(policy, start, count, count < policy.limit);
      });
    },

    /** Counts one event, for example a failed sign-in. */
    async record(policy: Policy, subject: string): Promise<void> {
      const start = windowStartOf(now(), policy.windowSeconds);
      await safely(policy, 0, () => store.increment(`${policy.name}:${subject}`, start, policy.windowSeconds));
    },
  };
}
