import assert from "node:assert/strict";
import { test } from "node:test";

import { slaTargets } from "../app/lib/sla.ts";

const order = ["urgent", "high", "normal", "low"];

test("every priority has a first-response and a resolution target", () => {
  assert.deepEqual(Object.keys(slaTargets).sort(), [...order].sort());
  for (const p of order) {
    assert.ok(slaTargets[p].firstResponseMin > 0, `${p} first response`);
    assert.ok(slaTargets[p].resolutionMin > 0, `${p} resolution`);
  }
});

test("a first response is always due before the resolution", () => {
  for (const p of order) assert.ok(slaTargets[p].firstResponseMin < slaTargets[p].resolutionMin, p);
});

test("more urgent tickets always have tighter targets", () => {
  for (let i = 1; i < order.length; i++) {
    assert.ok(slaTargets[order[i - 1]].firstResponseMin < slaTargets[order[i]].firstResponseMin, `first response ${order[i - 1]} < ${order[i]}`);
    assert.ok(slaTargets[order[i - 1]].resolutionMin < slaTargets[order[i]].resolutionMin, `resolution ${order[i - 1]} < ${order[i]}`);
  }
});
