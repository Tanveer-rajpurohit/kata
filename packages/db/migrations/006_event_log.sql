-- Up Migration
-- Append-only is enforced by app_user grants (INSERT, SELECT) in 008_grants_and_rls.
CREATE TABLE event_log (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type          text        NOT NULL CHECK (type IN (
                  'USER_REGISTERED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DELETED',
                  'SEATS_ADDED', 'BOOKING_HELD', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED',
                  'HOLD_RELEASED', 'HOLD_EXPIRED', 'USER_ROLE_CHANGED')),
  entity_type   text        NOT NULL CHECK (entity_type IN ('user', 'event', 'booking')),
  entity_id     uuid        NOT NULL,
  actor_user_id uuid,
  payload       jsonb       NOT NULL DEFAULT '{}'::jsonb,
  request_id    text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX event_log_entity_idx ON event_log (entity_type, entity_id, id);
CREATE INDEX event_log_type_created_idx ON event_log (type, created_at);

-- Down Migration
DROP TABLE event_log;
