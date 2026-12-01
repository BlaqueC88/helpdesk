export type MemberRole = "workspace_admin" | "support_manager" | "support_agent" | "requester";

const staff = ["workspace_admin", "support_manager", "support_agent"] as const;
const everyone = [...staff, "requester"] as const;
export const staffRoles: string[] = [...staff];

// One table decides who may do what. Pages never compare role names themselves.
const matrix = {
  "tickets.view_all": staff,
  "notes.view": staff,
  "ticket.suggest_reply": staff,
  "tickets.create": everyone,
  "tickets.update": staff,
  "tickets.assign": ["workspace_admin", "support_manager"],
  "notes.create": staff,
  "teams.manage": ["workspace_admin", "support_manager"],
  "categories.manage": ["workspace_admin", "support_manager"],
  "settings.manage": ["workspace_admin"],
  "reports.view": ["workspace_admin", "support_manager"],
  "kb.manage": staff,
  "members.manage": ["workspace_admin"],
  "billing.manage": ["workspace_admin"],
} as const satisfies Record<string, readonly MemberRole[]>;

export type Action = keyof typeof matrix;

export function can(role: MemberRole, action: Action): boolean {
  return (matrix[action] as readonly MemberRole[]).includes(role);
}

export function requireCan(role: MemberRole, action: Action): void {
  if (!can(role, action)) throw new Response("Forbidden", { status: 403 });
}
