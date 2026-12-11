-- Up Migration
CREATE TYPE event_category AS ENUM ('concert', 'conference', 'sports', 'theatre');

CREATE TABLE events (
  id                   uuid           PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code           text           NOT NULL CHECK (event_code ~ '^[A-Za-z0-9-]{3,32}$'),
  name                 text           NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  venue                text           NOT NULL CHECK (length(trim(venue)) BETWEEN 1 AND 200),
  category             event_category NOT NULL,
  starts_at            timestamptz    NOT NULL,
  ticket_price_paise   integer        NOT NULL CHECK (ticket_price_paise BETWEEN 0 AND 10000000),
  capacity             integer        NOT NULL CHECK (capacity BETWEEN 1 AND 100000),
  -- Written only by book/cancel/release/sweeper/add-seats via conditional UPDATE.
  -- The CHECK is the last line of defence against overselling.
  seats_available      integer        NOT NULL CHECK (seats_available >= 0),
  max_tickets_per_user integer        NOT NULL DEFAULT 10 CHECK (max_tickets_per_user BETWEEN 1 AND 50),
  created_by           uuid           NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  -- Optimistic lock for admin edits: UPDATE ... WHERE version = $n.
  version              integer        NOT NULL DEFAULT 1,
  created_at           timestamptz    NOT NULL DEFAULT now(),
  updated_at           timestamptz    NOT NULL DEFAULT now(),
  deleted_at           timestamptz,
  CONSTRAINT events_seats_within_capacity CHECK (seats_available <= capacity)
);

-- Partial: a soft-deleted event frees its code.
CREATE UNIQUE INDEX events_event_code_lower_uq ON events (lower(event_code)) WHERE deleted_at IS NULL;
CREATE INDEX events_starts_at_idx ON events (starts_at) WHERE deleted_at IS NULL;
CREATE INDEX events_category_starts_at_idx ON events (category, starts_at) WHERE deleted_at IS NULL;
CREATE INDEX events_price_idx ON events (ticket_price_paise) WHERE deleted_at IS NULL;

-- Down Migration
DROP TABLE events;
DROP TYPE event_category;
