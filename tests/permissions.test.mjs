import assert from "node:assert/strict";
import { test } from "node:test";

import { can } from "../app/.server/permissions.ts";

const roles = ["workspace_admin", "support_manager", "support_agent", "requester"];
const who = (action) => roles.filter((role) => can(role, action));

test("only staff can see internal notes, all tickets and AI suggestions", () => {
  for (const action of ["notes.view", "notes.create", "tickets.view_all", "tickets.update", "ticket.suggest_reply", "kb.manage"]) {
    assert.deepEqual(who(action), ["workspace_admin", "support_manager", "support_agent"], action);
  }
});

test("everyone can open a ticket", () => {
  assert.deepEqual(who("tickets.create"), roles);
});

test("reports, assigning, teams and categories are for admins and managers", () => {
  for (const action of ["reports.view", "tickets.assign", "teams.manage", "categories.manage"]) {
    assert.deepEqual(who(action), ["workspace_admin", "support_manager"], action);
  }
});

test("settings, members and billing are for the workspace admin only", () => {
  for (const action of ["settings.manage", "members.manage", "billing.manage"]) {
    assert.deepEqual(who(action), ["workspace_admin"], action);
  }
});

test("an unknown role can do nothing", () => {
  assert.equal(can("visitor", "tickets.create"), false);
});
