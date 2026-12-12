-- Up Migration
-- Re-entry is allowed: every scan of a live ticket admits. checked_in_at keeps
-- the first scan; scan_count tells door staff how many times it was used.
-- One UPDATE does both under the row lock, so exactly one scan sees count 1.
ALTER TABLE bookings
  ADD COLUMN scan_count integer NOT NULL DEFAULT 0 CHECK (scan_count >= 0),
  ADD CONSTRAINT bookings_scan_count_matches CHECK ((scan_count = 0) = (checked_in_at IS NULL));

-- Down Migration
ALTER TABLE bookings DROP CONSTRAINT bookings_scan_count_matches, DROP COLUMN scan_count;
