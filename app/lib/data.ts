// SAMPLE DATA ONLY. Nothing here is saved to, or loaded from, a database.

export type Role = "admin" | "manager" | "agent" | "requester";
export type Status = "open" | "pending" | "resolved" | "closed";
export type Priority = "urgent" | "high" | "normal" | "low";
export type ShellContext = { role: Role };

export type Ticket = {
  number: number;
  subject: string;
  status: Status;
  priority: Priority;
  category: string;
  team: string;
  requester: string;
  assignee: string | null;
  updated: string;
};

export type Message = {
  author: string;
  kind: "public" | "internal";
  at: string;
  body: string;
};

export const roleLabels: Record<Role, string> = {
  admin: "Workspace admin",
  manager: "Support manager",
  agent: "Support agent",
  requester: "Requester",
};

export const currentRequester = "Priya Naidoo";

export const tickets: Ticket[] = [
  { number: 1048, subject: "Cannot connect to the office VPN", status: "open", priority: "urgent", category: "Network", team: "IT support", requester: "Priya Naidoo", assignee: "Sipho Dlamini", updated: "12 min ago" },
  { number: 1047, subject: "Shared mailbox access for finance", status: "open", priority: "high", category: "Access", team: "IT support", requester: "Marcus Webb", assignee: null, updated: "35 min ago" },
  { number: 1046, subject: "Invoice PDF fails to generate", status: "pending", priority: "high", category: "Software", team: "Finance systems", requester: "Lerato Mokoena", assignee: "Aisha Patel", updated: "1 hr ago" },
  { number: 1045, subject: "Laptop setup for new starter", status: "open", priority: "normal", category: "Hardware", team: "IT support", requester: "Priya Naidoo", assignee: "Tom Becker", updated: "2 hr ago" },
  { number: 1044, subject: "Wi-Fi drops in meeting room B", status: "pending", priority: "normal", category: "Network", team: "IT support", requester: "Jonas Keller", assignee: "Sipho Dlamini", updated: "Yesterday" },
  { number: 1043, subject: "Request for a second monitor", status: "resolved", priority: "low", category: "Hardware", team: "IT support", requester: "Priya Naidoo", assignee: "Tom Becker", updated: "Yesterday" },
  { number: 1042, subject: "Password reset loops back to sign-in", status: "open", priority: "high", category: "Access", team: "IT support", requester: "Nadia Frost", assignee: null, updated: "2 days ago" },
  { number: 1041, subject: "Printer on level 2 is offline", status: "closed", priority: "low", category: "Hardware", team: "Facilities", requester: "Jonas Keller", assignee: "Aisha Patel", updated: "3 days ago" },
];

export const sampleThread: Message[] = [
  { author: "Priya Naidoo", kind: "public", at: "09:12", body: "The VPN client says the connection timed out. It worked yesterday and I need access before 11:00." },
  { author: "Sipho Dlamini", kind: "public", at: "09:20", body: "Thanks Priya. Could you tell us which network you are on and send a screenshot of the error?" },
  { author: "Sipho Dlamini", kind: "internal", at: "09:24", body: "Gateway logs show repeated failed handshakes from her account. Checking whether the certificate expired overnight." },
  { author: "Sipho Dlamini", kind: "public", at: "09:41", body: "We found the cause and are renewing your certificate now. We will confirm when you can reconnect." },
];

const isUnresolved = (t: Ticket) => t.status === "open" || t.status === "pending";
const isHigh = (t: Ticket) => t.priority === "urgent" || t.priority === "high";

export const getHighPriority = () => tickets.filter((t) => isUnresolved(t) && isHigh(t));

export function getStats() {
  const active = tickets.filter(isUnresolved);

  return {
    open: tickets.filter((t) => t.status === "open").length,
    unresolved: active.length,
    highPriority: getHighPriority().length,
    unassigned: active.filter((t) => !t.assignee).length,
  };
}

export function getWorkload() {
  const counts = new Map<string, number>();

  for (const t of tickets.filter(isUnresolved)) {
    if (t.assignee) counts.set(t.assignee, (counts.get(t.assignee) ?? 0) + 1);
  }

  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

export const activity = [
  { at: "12 min ago", text: "Sipho Dlamini replied on #1048" },
  { at: "35 min ago", text: "Marcus Webb opened #1047" },
  { at: "1 hr ago", text: "Aisha Patel set #1046 to pending" },
  { at: "Yesterday", text: "Tom Becker resolved #1043" },
];
