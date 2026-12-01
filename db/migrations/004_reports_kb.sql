-- Milestone 5: knowledge base (full-text search) and reporting indexes
ALTER TABLE kb_articles
  ADD COLUMN created_by UUID,
  ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN search tsvector GENERATED ALWAYS AS (to_tsvector('english', title || ' ' || body)) STORED;

CREATE INDEX kb_articles_search_idx ON kb_articles USING GIN (search);
CREATE INDEX kb_articles_tenant_idx ON kb_articles (tenant_id, published, updated_at DESC);
CREATE INDEX tickets_tenant_created_idx ON tickets (tenant_id, created_at DESC);

-- Requesters only ever see published articles. Staff see drafts as well.
ALTER TABLE kb_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_articles FORCE ROW LEVEL SECURITY;
CREATE POLICY kb_access ON kb_articles USING (
  tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
  AND (published OR current_setting('app.role', true) <> 'requester')
);
