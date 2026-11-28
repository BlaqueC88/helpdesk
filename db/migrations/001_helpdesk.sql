-- One shared database and schema. Every tenant-owned table carries tenant_id.

CREATE TABLE plans (
  id TEXT PRIMARY KEY,                          -- 'trial', 'starter', 'business'
  name TEXT NOT NULL,
  monthly_price_cents INTEGER NOT NULL DEFAULT 0,
  annual_price_cents INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE plan_entitlements (                -- configurable, not hardcoded in the UI
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  key TEXT NOT NULL,                            -- 'max_agents', 'knowledge_base', 'sla_reports'
  value JSONB NOT NULL,                         -- 5, true, ...
  PRIMARY KEY (plan_id, key)
);

CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  logo_url TEXT,
  settings JSONB NOT NULL DEFAULT '{}',         -- branding, workflow, notification defaults
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subscriptions (
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  status TEXT NOT NULL CHECK (status IN ('trialing', 'active', 'past_due', 'canceled')),
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('month', 'year')),
  trial_ends_at TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  provider_customer_id TEXT
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_platform_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX users_email_key ON users (LOWER(email));

CREATE TABLE memberships (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('workspace_admin', 'support_manager', 'support_agent', 'requester')),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE TABLE invitations (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('workspace_admin', 'support_manager', 'support_agent', 'requester')),
  token_hash TEXT NOT NULL,                     -- store a hash, never the token
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE teams (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE categories (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  default_team_id UUID,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, default_team_id) REFERENCES teams (tenant_id, id)
);

CREATE TABLE tenant_counters (                  -- per-tenant ticket numbers: lock row, add 1
  tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  next_ticket_number INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE tickets (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  number INTEGER NOT NULL,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
  category_id UUID,
  requester_id UUID NOT NULL,
  assignee_id UUID,
  team_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  first_response_at TIMESTAMPTZ,                -- reporting and SLA
  resolved_at TIMESTAMPTZ,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, requester_id) REFERENCES memberships (tenant_id, user_id),
  FOREIGN KEY (tenant_id, assignee_id) REFERENCES memberships (tenant_id, user_id),
  FOREIGN KEY (tenant_id, category_id) REFERENCES categories (tenant_id, id),
  FOREIGN KEY (tenant_id, team_id) REFERENCES teams (tenant_id, id)
);

CREATE TABLE ticket_messages (
  tenant_id UUID NOT NULL,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL,
  author_id UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('public', 'internal')),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES tickets (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, author_id) REFERENCES memberships (tenant_id, user_id)
);

CREATE TABLE attachments (                      -- files live in object storage, not the database
  tenant_id UUID NOT NULL,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL,
  storage_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, message_id) REFERENCES ticket_messages (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE kb_articles (
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (tenant_id, id)
);

-- Row-level security. The app connects as a NON-owner role, so FORCE applies.
-- Each request opens a transaction and runs:
--   SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true), set_config('app.role', $3, true);
-- Missing settings evaluate to NULL, so access is denied by default.

ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY tickets_access ON tickets USING (
  tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
  AND (
    current_setting('app.role', true) <> 'requester'
    OR requester_id = NULLIF(current_setting('app.user_id', true), '')::uuid
  )
);

ALTER TABLE ticket_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_messages FORCE ROW LEVEL SECURITY;
CREATE POLICY messages_access ON ticket_messages USING (
  tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
  AND (kind = 'public' OR current_setting('app.role', true) <> 'requester')
);
-- Repeat the tenant_id policy for every other tenant-owned table.

-- Milestone 2 additions
ALTER TABLE memberships ADD COLUMN joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE sessions (                         -- only a hash of the cookie token is stored
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE usage_counters (                   -- monthly usage against entitlements
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  period DATE NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, key, period)
);

-- Placeholder plans. Prices are not decided yet, so they stay at 0.
INSERT INTO plans (id, name) VALUES ('trial', 'Trial'), ('starter', 'Starter'), ('business', 'Business');
INSERT INTO plan_entitlements (plan_id, key, value) VALUES
  ('trial', 'max_agents', '5'),      ('trial', 'ai_suggestions_per_month', '30'),
  ('starter', 'max_agents', '10'),   ('starter', 'ai_suggestions_per_month', '100'),
  ('business', 'max_agents', '50'),  ('business', 'ai_suggestions_per_month', '1000');
