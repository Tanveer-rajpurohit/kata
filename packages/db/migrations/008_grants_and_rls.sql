-- Up Migration
-- Least privilege: the API runs as app_user. The role is NOLOGIN here; the
-- deploy sets a password (ALTER ROLE app_user LOGIN PASSWORD ...) from a secret.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE ON users, events, bookings TO app_user;
GRANT SELECT, INSERT, DELETE ON idempotency_keys TO app_user;
-- Append-only by grant, not by promise.
GRANT SELECT, INSERT ON event_log TO app_user;

-- Role-level settings survive transaction pooling (PgBouncer / Supabase).
ALTER ROLE app_user SET lock_timeout = '2s';
ALTER ROLE app_user SET statement_timeout = '5s';
ALTER ROLE app_user SET idle_in_transaction_session_timeout = '10s';
ALTER ROLE app_user SET timezone = 'UTC';

-- RLS on for every table. Only app_user gets a policy, so any other role
-- (e.g. a hosted REST layer using an anon key) sees nothing. Owners
-- (migrator, test superuser) bypass RLS as usual.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_app_user ON users TO app_user USING (true) WITH CHECK (true);
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
CREATE POLICY events_app_user ON events TO app_user USING (true) WITH CHECK (true);
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
CREATE POLICY bookings_app_user ON bookings TO app_user USING (true) WITH CHECK (true);
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY idempotency_keys_app_user ON idempotency_keys TO app_user USING (true) WITH CHECK (true);
ALTER TABLE event_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY event_log_app_user ON event_log TO app_user USING (true) WITH CHECK (true);

-- Down Migration
DROP POLICY users_app_user ON users;
DROP POLICY events_app_user ON events;
DROP POLICY bookings_app_user ON bookings;
DROP POLICY idempotency_keys_app_user ON idempotency_keys;
DROP POLICY event_log_app_user ON event_log;
ALTER TABLE event_log DISABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys DISABLE ROW LEVEL SECURITY;
ALTER TABLE bookings DISABLE ROW LEVEL SECURITY;
ALTER TABLE events DISABLE ROW LEVEL SECURITY;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON users, events, bookings, idempotency_keys, event_log FROM app_user;
REVOKE USAGE ON SCHEMA public FROM app_user;
DROP ROLE app_user;
