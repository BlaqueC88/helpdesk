import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

const config = JSON.parse(fs.readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const rule = config.headers.find((h) => h.source === "/(.*)");
const header = (name) => rule?.headers.find((h) => h.key.toLowerCase() === name.toLowerCase())?.value;

test("security headers are sent on every route", () => {
  assert.ok(rule, 'vercel.json needs a header rule for "/(.*)"');
  for (const name of ["Content-Security-Policy", "Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy"]) {
    assert.ok(header(name), `${name} is missing`);
  }
  assert.equal(header("X-Content-Type-Options"), "nosniff");
  assert.equal(header("X-Frame-Options"), "DENY");
});

test("the content security policy blocks framing, plugins, base-tag tricks and foreign scripts", () => {
  const csp = header("Content-Security-Policy");
  const directive = (name) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";

  assert.equal(directive("default-src"), "default-src 'self'");
  assert.equal(directive("frame-ancestors"), "frame-ancestors 'none'");
  assert.equal(directive("object-src"), "object-src 'none'");
  assert.equal(directive("base-uri"), "base-uri 'self'");
  assert.equal(directive("form-action"), "form-action 'self'");
  assert.ok(!directive("script-src").includes("*"), "script-src must not allow wildcards");
  assert.ok(!directive("script-src").includes("http"), "script-src must not allow other sites");
  assert.ok(!csp.includes("'unsafe-eval'"), "no unsafe-eval");
});

test("the only outside hosts allowed are Google Fonts", () => {
  const hosts = [...header("Content-Security-Policy").matchAll(/https?:\/\/[^\s;]+/g)].map((m) => m[0]).sort();
  assert.deepEqual(hosts, ["https://fonts.googleapis.com", "https://fonts.gstatic.com"]);
});
