-- Up Migration
-- Refresh tokens: opaque, rotated on every use, stored only as SHA-256.
-- family_id ties every rotation of one login together, so replaying a rotated
-- token revokes that login (and only that login).
CREATE TABLE refresh_tokens (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  family_id   uuid        NOT NULL,
  -- users.token_version at issue time: a bump (password reset, demotion) kills refresh too.
  token_version integer   NOT NULL,
  token_hash  text        NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE INDEX refresh_tokens_family_idx ON refresh_tokens (family_id) WHERE revoked_at IS NULL;
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id) WHERE revoked_at IS NULL;
CREATE INDEX refresh_tokens_expires_idx ON refresh_tokens (expires_at);

-- Password reset: single use (used_at), short-lived, hash only.
CREATE TABLE password_reset_tokens (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  text        NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (user_id) WHERE used_at IS NULL;

ALTER TABLE event_log DROP CONSTRAINT event_log_type_check;
ALTER TABLE event_log ADD CONSTRAINT event_log_type_check CHECK (type IN (
  'USER_REGISTERED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DELETED',
  'SEATS_ADDED', 'BOOKING_HELD', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED',
  'HOLD_RELEASED', 'HOLD_EXPIRED', 'USER_ROLE_CHANGED', 'PASSWORD_RESET'));

GRANT SELECT, INSERT, UPDATE, DELETE ON refresh_tokens, password_reset_tokens TO app_user;
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY refresh_tokens_app_user ON refresh_tokens TO app_user USING (true) WITH CHECK (true);
ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY password_reset_tokens_app_user ON password_reset_tokens TO app_user USING (true) WITH CHECK (true);

-- Down Migration
ALTER TABLE event_log DROP CONSTRAINT event_log_type_check;
ALTER TABLE event_log ADD CONSTRAINT event_log_type_check CHECK (type IN (
  'USER_REGISTERED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DELETED',
  'SEATS_ADDED', 'BOOKING_HELD', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED',
  'HOLD_RELEASED', 'HOLD_EXPIRED', 'USER_ROLE_CHANGED'));
DROP TABLE password_reset_tokens;
DROP TABLE refresh_tokens;
