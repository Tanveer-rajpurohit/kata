/**
 * Where event photos live. S3Storage talks to MinIO in dev and AWS S3 in
 * production; tests use an in-memory fake. Bytes never touch Postgres.
 */
export interface ObjectStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** URL a browser can load the object from (public-read bucket or CDN). */
  publicUrl(key: string): string;
}
