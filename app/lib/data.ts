// Shared types and labels. Ticket data now comes from the database (see app/.server/tickets.ts).

export type Role = "admin" | "manager" | "agent" | "requester";
export type Status = "open" | "pending" | "resolved" | "closed";
export type Priority = "urgent" | "high" | "normal" | "low";
export type ShellContext = { role: Role };

export const statuses: Status[] = ["open", "pending", "resolved", "closed"];
export const priorities: Priority[] = ["urgent", "high", "normal", "low"];

export const roleLabels: Record<Role, string> = {
  admin: "Workspace admin",
  manager: "Support manager",
  agent: "Support agent",
  requester: "Requester",
};

// Preset brand colours. Each keeps white text readable (contrast 4.5:1 or better).
export const brandColors = [
  { name: "Teal", value: "#0f766e" },
  { name: "Indigo", value: "#4338ca" },
  { name: "Blue", value: "#1d4ed8" },
  { name: "Rose", value: "#be123c" },
  { name: "Slate", value: "#334155" },
];

export const memberRoleLabels: Record<string, string> = {
  workspace_admin: "Workspace admin",
  support_manager: "Support manager",
  support_agent: "Support agent",
  requester: "Requester",
};
