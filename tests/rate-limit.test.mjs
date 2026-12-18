import assert from "node:assert/strict";
import { test } from "node:test";

import { clientIp, createLimiter, isDemoEmail, subjectKey, tooManyMessage, windowStartOf } from "../app/.server/rate-limit.ts";

// An in-memory stand-in for the database store.
function memoryStore() {
  const counts = new Map();
  return {
    async increment(key, start) {
      const id = `${key}@${start}`;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      return counts.get(id);
    },
    async peek(key, start) {
      return counts.get(`${key}@${start}`) ?? 0;
    },
  };
}

const policy = { name: "test", limit: 3, windowSeconds: 60 };

test("allows requests up to the limit, then blocks", async () => {
  const limiter = createLimiter(memoryStore(), () => 1_000_000);
  const results = [];
  for (let i = 0; i < 5; i++) results.push(await limiter.hit(policy, "a"));

  assert.deepEqual(results.map((r) => r.allowed), [true, true, true, false, false]);
  assert.deepEqual(results.map((r) => r.remaining), [2, 1, 0, 0, 0]);
});

test("tells the caller how long to wait, never less than one second", async () => {
  const limiter = createLimiter(memoryStore(), () => 1_000_000_000); // exactly on a window boundary
  for (let i = 0; i < 3; i++) await limiter.hit(policy, "a");
  const blocked = await limiter.hit(policy, "a");

  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1 && blocked.retryAfterSeconds <= 60);
});

test("a new window starts a fresh count", async () => {
  let now = 1_000_000_000;
  const limiter = createLimiter(memoryStore(), () => now);
  for (let i = 0; i < 4; i++) await limiter.hit(policy, "a");
  assert.equal((await limiter.hit(policy, "a")).allowed, false);

  now += 61_000;
  assert.equal((await limiter.hit(policy, "a")).allowed, true);
});

test("different subjects are counted separately", async () => {
  const limiter = createLimiter(memoryStore(), () => 1_000_000);
  for (let i = 0; i < 4; i++) await limiter.hit(policy, "a");

  assert.equal((await limiter.hit(policy, "a")).allowed, false);
  assert.equal((await limiter.hit(policy, "b")).allowed, true);
});

test("check() blocks only after enough failures have been recorded", async () => {
  const limiter = createLimiter(memoryStore(), () => 1_000_000);

  assert.equal((await limiter.check(policy, "a")).allowed, true);
  await limiter.record(policy, "a");
  await limiter.record(policy, "a");
  assert.equal((await limiter.check(policy, "a")).allowed, true);
  await limiter.record(policy, "a");
  assert.equal((await limiter.check(policy, "a")).allowed, false);
});

test("if the store fails, requests are allowed instead of locking everyone out", async () => {
  const broken = { increment: async () => { throw new Error("down"); }, peek: async () => { throw new Error("down"); } };
  const limiter = createLimiter(broken, () => 1_000_000);
  const originalError = console.error;
  console.error = () => {};

  try {
    assert.equal((await limiter.hit(policy, "a")).allowed, true);
    assert.equal((await limiter.check(policy, "a")).allowed, true);
    await limiter.record(policy, "a");
  } finally {
    console.error = originalError;
  }
});

test("windows line up on multiples of their length", () => {
  assert.equal(windowStartOf(125_000, 60), 120);
  assert.equal(windowStartOf(120_000, 60), 120);
});

test("clientIp takes the first forwarded address, then x-real-ip, then 'unknown'", () => {
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "41.0.0.1, 10.0.0.2" })), "41.0.0.1");
  assert.equal(clientIp(new Headers({ "x-real-ip": "41.0.0.9" })), "41.0.0.9");
  assert.equal(clientIp(new Headers()), "unknown");
});

test("subjectKey is stable, ignores case and does not contain the raw value", () => {
  assert.equal(subjectKey("Priya@Example.com"), subjectKey(" priya@example.com "));
  assert.ok(!subjectKey("priya@example.com").includes("priya"));
  assert.notEqual(subjectKey("a"), subjectKey("b"));
});

test("demo accounts are recognised, real ones are not", () => {
  assert.equal(isDemoEmail("Priya@acme-demo.test"), true);
  assert.equal(isDemoEmail("priya@acme-demo.test.evil.com"), false);
  assert.equal(isDemoEmail("priya@example.com"), false);
});

test("the wait message uses whole minutes", () => {
  assert.equal(tooManyMessage(30), "Too many attempts. Try again in 1 minute.");
  assert.equal(tooManyMessage(61), "Too many attempts. Try again in 2 minutes.");
});
