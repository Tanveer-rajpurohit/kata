-- Up Migration
-- The booking transaction stores its response on the key row it claimed
-- (UPDATE ... SET response_status, response_body). 008 granted only
-- SELECT/INSERT/DELETE, so every keyed booking failed as app_user.
-- Found by tests/integration/security/least-privilege-flow.test.ts.
GRANT UPDATE ON idempotency_keys TO app_user;

-- Down Migration
REVOKE UPDATE ON idempotency_keys FROM app_user;
