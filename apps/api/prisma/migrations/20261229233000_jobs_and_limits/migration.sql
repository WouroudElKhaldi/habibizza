-- What the base of the server needs, without Redis: ADR-028
SET lock_timeout = '5s';

-- 1. Events are jobs too: they wait before the next try, and one that gave up stays visible
ALTER TABLE outbox_events
  ALTER COLUMN aggregate_id DROP NOT NULL,
  ADD COLUMN next_try_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN failed_at   TIMESTAMPTZ(3),
  ADD COLUMN last_error  VARCHAR(200),
  ADD CONSTRAINT ck_outbox_end CHECK (published_at IS NULL OR failed_at IS NULL);
DROP INDEX ix_outbox_pending;
CREATE INDEX ix_outbox_pending ON outbox_events (next_try_at, created_at) WHERE published_at IS NULL AND failed_at IS NULL;

-- 2. Counters. UNLOGGED: quick to write, and empty after a crash, which is fine for them.
CREATE UNLOGGED TABLE rate_limits (
  key          VARCHAR(160) NOT NULL,
  window_start TIMESTAMPTZ(3) NOT NULL,
  hits         INTEGER NOT NULL,
  expires_at   TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT rate_limits_pkey PRIMARY KEY (key, window_start)
);
CREATE INDEX rate_limits_expires_at_idx ON rate_limits (expires_at);
