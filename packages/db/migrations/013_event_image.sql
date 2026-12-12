-- Up Migration
-- One photo per event. The bytes live in object storage (MinIO/S3); the row
-- keeps only the public URL. Null means "no photo yet" and the web shows a default.
ALTER TABLE events
  ADD COLUMN image_url text CHECK (image_url IS NULL OR length(image_url) <= 2048);

-- Down Migration
ALTER TABLE events DROP COLUMN image_url;
