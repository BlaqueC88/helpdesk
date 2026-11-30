-- Milestone 4: invitations, teams, categories
-- Invitations have no row-level security: accepting one happens before a workspace is known,
-- so every invitation query filters by tenant_id (or by the token hash) explicitly.
ALTER TABLE invitations
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN revoked_at TIMESTAMPTZ;
CREATE UNIQUE INDEX invitations_token_idx ON invitations (token_hash);
CREATE INDEX invitations_tenant_idx ON invitations (tenant_id, created_at DESC);

CREATE UNIQUE INDEX teams_name_idx ON teams (tenant_id, LOWER(name));
CREATE UNIQUE INDEX categories_name_idx ON categories (tenant_id, LOWER(name));

ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams FORCE ROW LEVEL SECURITY;
CREATE POLICY teams_access ON teams
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories FORCE ROW LEVEL SECURITY;
CREATE POLICY categories_access ON categories
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
