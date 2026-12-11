-- Up Migration
CREATE TYPE booking_status AS ENUM ('HELD', 'CONFIRMED', 'CANCELLED', 'RELEASED', 'EXPIRED');

CREATE TABLE bookings (
  id                uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid           NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  event_id          uuid           NOT NULL REFERENCES events (id) ON DELETE RESTRICT,
  tickets           integer        NOT NULL CHECK (tickets BETWEEN 1 AND 50),
  -- Price copied at booking time so later price edits never change past bookings.
  unit_price_paise  integer        NOT NULL CHECK (unit_price_paise >= 0),
  total_price_paise bigint         NOT NULL,
  status            booking_status NOT NULL,
  expires_at        timestamptz,
  created_at        timestamptz    NOT NULL DEFAULT now(),
  updated_at        timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT bookings_total_matches CHECK (total_price_paise = unit_price_paise::bigint * tickets),
  CONSTRAINT bookings_expires_iff_held CHECK ((status = 'HELD') = (expires_at IS NOT NULL))
);

CREATE INDEX bookings_user_created_idx ON bookings (user_id, created_at DESC);
-- Per-user cap is summed while the event row is locked: keep it an index-only lookup.
CREATE INDEX bookings_active_event_user_idx ON bookings (event_id, user_id) INCLUDE (tickets)
  WHERE status IN ('HELD', 'CONFIRMED');
CREATE INDEX bookings_held_expires_idx ON bookings (expires_at) WHERE status = 'HELD';
CREATE UNIQUE INDEX bookings_one_live_hold_uq ON bookings (user_id, event_id) WHERE status = 'HELD';

-- Down Migration
DROP TABLE bookings;
DROP TYPE booking_status;
