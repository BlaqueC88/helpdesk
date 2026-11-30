import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("auth/signin", "routes/auth.signin.tsx"),
  route("auth/signup", "routes/auth.signup.tsx"),
  route("auth/signout", "routes/auth.signout.tsx"),
  route("invite/:token", "routes/invite.tsx"),
  layout("routes/shell.tsx", [
    index("routes/dashboard.tsx"),
    route("tickets", "routes/tickets.tsx"),
    route("tickets/new", "routes/tickets.new.tsx"),
    route("tickets/:ticketId", "routes/ticket.tsx"),
    route("knowledge-base", "routes/planned.tsx", { id: "knowledge-base" }),
    route("reports", "routes/planned.tsx", { id: "reports" }),
    route("settings", "routes/settings.tsx", [
      index("routes/settings.index.tsx"),
      route("members", "routes/settings.members.tsx"),
      route("teams", "routes/settings.teams.tsx"),
      route("categories", "routes/settings.categories.tsx"),
    ]),
    route("billing", "routes/planned.tsx", { id: "billing" }),
  ]),
] satisfies RouteConfig;
