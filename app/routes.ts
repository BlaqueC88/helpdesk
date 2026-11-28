import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  route("auth/signin", "routes/auth.signin.tsx"),
  route("auth/signup", "routes/auth.signup.tsx"),
  route("auth/signout", "routes/auth.signout.tsx"),
  layout("routes/shell.tsx", [
    index("routes/dashboard.tsx"),
    route("tickets", "routes/tickets.tsx"),
    route("tickets/new", "routes/tickets.new.tsx"),
    route("tickets/:ticketId", "routes/ticket.tsx"),
    route("knowledge-base", "routes/planned.tsx", { id: "knowledge-base" }),
    route("reports", "routes/planned.tsx", { id: "reports" }),
    route("teams", "routes/planned.tsx", { id: "teams" }),
    route("settings", "routes/planned.tsx", { id: "settings" }),
    route("billing", "routes/planned.tsx", { id: "billing" }),
  ]),
] satisfies RouteConfig;
