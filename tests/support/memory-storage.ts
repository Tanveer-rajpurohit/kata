import type { ObjectStorage } from "../../apps/api/src/lib/storage/object-storage.js";

/** Keeps uploads in a Map so tests can see what was stored without MinIO. */
export class MemoryStorage implements ObjectStorage {
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();
  constructor(private readonly baseUrl = "http://media.test/kata-media") {}

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, { body, contentType });
  }

  publicUrl(key: string): string {
    return `${this.baseUrl}/${key}`;
  }
}
