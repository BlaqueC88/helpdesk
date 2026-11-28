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
