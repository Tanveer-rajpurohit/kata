-- Up Migration
-- Door check-in. One QR per confirmed booking admits the whole party once.
-- checked_in_at is set by a conditional UPDATE (... AND checked_in_at IS NULL),
-- so two simultaneous scans cannot both admit.
ALTER TABLE bookings
  ADD COLUMN checked_in_at timestamptz,
  ADD COLUMN checked_in_by uuid REFERENCES users (id) ON DELETE RESTRICT,
  ADD CONSTRAINT bookings_checked_in_pair CHECK ((checked_in_at IS NULL) = (checked_in_by IS NULL)),
  -- Only a live ticket can be used; a used ticket cannot then be cancelled.
  ADD CONSTRAINT bookings_checked_in_confirmed CHECK (checked_in_at IS NULL OR status = 'CONFIRMED');

ALTER TABLE event_log DROP CONSTRAINT event_log_type_check;
ALTER TABLE event_log ADD CONSTRAINT event_log_type_check CHECK (type IN (
  'USER_REGISTERED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DELETED',
  'SEATS_ADDED', 'BOOKING_HELD', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED',
  'HOLD_RELEASED', 'HOLD_EXPIRED', 'USER_ROLE_CHANGED', 'PASSWORD_RESET',
  'TICKET_CHECKED_IN'));

-- Down Migration
ALTER TABLE event_log DROP CONSTRAINT event_log_type_check;
ALTER TABLE event_log ADD CONSTRAINT event_log_type_check CHECK (type IN (
  'USER_REGISTERED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DELETED',
  'SEATS_ADDED', 'BOOKING_HELD', 'BOOKING_CONFIRMED', 'BOOKING_CANCELLED',
  'HOLD_RELEASED', 'HOLD_EXPIRED', 'USER_ROLE_CHANGED', 'PASSWORD_RESET'));
ALTER TABLE bookings
  DROP CONSTRAINT bookings_checked_in_confirmed,
  DROP CONSTRAINT bookings_checked_in_pair,
  DROP COLUMN checked_in_by,
  DROP COLUMN checked_in_at;
