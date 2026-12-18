import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("auth/signin", "routes/auth.signin.tsx"),
  route("auth/signup", "routes/auth.signup.tsx"),
  route("auth/signout", "routes/auth.signout.tsx"),
  route("invite/:token", "routes/invite.tsx"),
  layout("routes/shell.tsx", [
    route("dashboard", "routes/dashboard.tsx"),
    route("tickets", "routes/tickets.tsx"),
    route("tickets/new", "routes/tickets.new.tsx"),
    route("tickets/:ticketId", "routes/ticket.tsx"),
    route("knowledge-base", "routes/kb.index.tsx"),
    route("knowledge-base/new", "routes/kb.new.tsx"),
    route("knowledge-base/suggest", "routes/kb.suggest.tsx"),
    route("knowledge-base/:articleId", "routes/kb.article.tsx"),
    route("reports", "routes/reports.tsx"),
    route("settings", "routes/settings.tsx", [
      index("routes/settings.index.tsx"),
      route("members", "routes/settings.members.tsx"),
      route("teams", "routes/settings.teams.tsx"),
      route("categories", "routes/settings.categories.tsx"),
    ]),
    route("billing", "routes/planned.tsx", { id: "billing" }),
  ]),
] satisfies RouteConfig;
