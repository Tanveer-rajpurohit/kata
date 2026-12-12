import type { Clock } from "../clock.js";
import type { ObjectStorage } from "./object-storage.js";
import { type S3Credentials, sha256OfBody, signS3Request } from "./s3-signer.js";

const PUT_TIMEOUT_MS = 10_000;

export interface S3StorageOptions {
  /** e.g. http://localhost:9000 (MinIO) or https://s3.ap-south-1.amazonaws.com */
  endpoint: string;
  region: string;
  bucket: string;
  credentials: S3Credentials;
  /** Base URL objects are served from (bucket URL or CDN), without a trailing slash. */
  publicBaseUrl: string;
  clock: Clock;
}

/** Path-style requests (endpoint/bucket/key): what MinIO needs, and S3 still accepts. */
export class S3Storage implements ObjectStorage {
  constructor(private readonly options: S3StorageOptions) {}

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    const { endpoint, bucket, region, credentials, clock } = this.options;
    const url = new URL(`${endpoint.replace(/\/$/, "")}/${bucket}/${key}`);
    const signed = signS3Request({
      method: "PUT",
      url,
      headers: { "content-type": contentType },
      payloadSha256: sha256OfBody(body),
      credentials,
      region,
      now: clock.now(),
    });
    const { host: _host, ...headers } = signed.headers; // fetch sets Host itself
    const res = await fetch(url, {
      method: "PUT",
      headers: { ...headers, authorization: signed.authorization },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(PUT_TIMEOUT_MS),
    });
    if (!res.ok) {
      // S3 error bodies are XML with the bucket name; keep them in the server log only.
      throw new Error(`S3 PUT ${key} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
    }
  }

  publicUrl(key: string): string {
    return `${this.options.publicBaseUrl.replace(/\/$/, "")}/${key}`;
  }
}
