-- Milestone 3: saved tickets
CREATE INDEX tickets_tenant_status_updated_idx ON tickets (tenant_id, status, updated_at DESC);
CREATE INDEX ticket_messages_ticket_idx ON ticket_messages (tenant_id, ticket_id, created_at);

-- A message is only visible, or writable, when its ticket is visible to the same user.
-- (Foreign-key checks skip row-level security, so this closes that gap in the database.)
DROP POLICY messages_access ON ticket_messages;
CREATE POLICY messages_access ON ticket_messages USING (
  tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
  AND (kind = 'public' OR current_setting('app.role', true) <> 'requester')
  AND EXISTS (
    SELECT 1 FROM tickets t
    WHERE t.tenant_id = ticket_messages.tenant_id AND t.id = ticket_messages.ticket_id
  )
);
