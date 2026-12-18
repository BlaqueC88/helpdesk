-- Counters for rate limiting. Not tenant data (limits apply before anyone is signed in), so no tenant_id
-- and no row-level security. Keys hold a hash of the IP address, email or user id, never the raw value.
CREATE TABLE rate_limits (
  key          TEXT        NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count        INTEGER     NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX rate_limits_expires_at_idx ON rate_limits (expires_at);
