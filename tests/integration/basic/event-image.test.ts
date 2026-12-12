import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../../support/build-test-app.js";
import { createTestPool, truncateAll } from "../../support/db.js";
import { bearer, insertEvent, registerAdmin, registerUser, type TestUser } from "../../support/fixtures.js";
import { expectError } from "../../support/http.js";
import { MemoryStorage } from "../../support/memory-storage.js";

// Smallest real files: the server checks the leading bytes, not just the header.
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(32)]);
const FIVE_MB = 5 * 1024 * 1024;

// Admins attach one photo per event. Bytes go API -> object storage (MinIO in
// dev, S3 in prod); the event stores only the public URL.
describe("PUT /api/events/:id/image", () => {
  const storage = new MemoryStorage();
  const { app, pool } = buildTestApp({ pool: createTestPool(), storage });
  let admin: TestUser;
  let eventId: string;

  beforeEach(async () => {
    await truncateAll(pool);
    storage.objects.clear();
    admin = await registerAdmin(app, pool);
    eventId = (await insertEvent(pool, admin.id)).id;
  });
  afterAll(async () => {
    await pool.end();
  });

  const upload = (body: Buffer, type: string, token = admin.token, id = eventId) =>
    request(app).put(`/api/events/${id}/image`).set(bearer(token)).set("Content-Type", type).send(body);

  it.each([
    ["image/png", PNG, "png"],
    ["image/jpeg", JPEG, "jpg"],
    ["image/webp", WEBP, "webp"],
  ])("should store a %s and return the event with its public imageUrl", async (type, body, ext) => {
    const res = await upload(body, type);
    const [key, stored] = [...storage.objects.entries()][0]!;
    expect({
      status: res.status,
      imageUrl: res.body.event.imageUrl,
      key,
      contentType: stored.contentType,
      sameBytes: stored.body.equals(body),
    }).toEqual({
      status: 200,
      imageUrl: `http://media.test/kata-media/${key}`,
      key: expect.stringMatching(new RegExp(`^events/${eventId}/[0-9a-f-]{36}\\.${ext}$`)),
      contentType: type,
      sameBytes: true,
    });
  });

  it("should show the photo on later reads of the event", async () => {
    const { body } = await upload(PNG, "image/png");
    const user = await registerUser(app);
    const read = await request(app).get(`/api/events/${eventId}`).set(bearer(user.token));
    expect(read.body.event.imageUrl).toBe(body.event.imageUrl);
  });

  it("should give events without a photo imageUrl null", async () => {
    const read = await request(app).get(`/api/events/${eventId}`).set(bearer(admin.token));
    expect(read.body.event.imageUrl).toBeNull();
  });

  it("should not bump the edit version, so an open edit form can still save", async () => {
    const res = await upload(PNG, "image/png");
    expect(res.body.event.version).toBe(1);
  });

  it("should return 415 UNSUPPORTED_IMAGE for a type that is not jpeg, png or webp", async () => {
    expectError(await upload(Buffer.from("GIF89a"), "image/gif"), 415, "UNSUPPORTED_IMAGE");
    expect(storage.objects.size).toBe(0);
  });

  it("should return 415 UNSUPPORTED_IMAGE when the bytes do not match the declared type", async () => {
    expectError(await upload(Buffer.from("<svg onload=alert(1)>"), "image/png"), 415, "UNSUPPORTED_IMAGE");
    expect(storage.objects.size).toBe(0);
  });

  it("should return 413 PAYLOAD_TOO_LARGE above 5 MB", async () => {
    expectError(await upload(Buffer.concat([PNG, Buffer.alloc(FIVE_MB)]), "image/png"), 413, "PAYLOAD_TOO_LARGE");
  });

  it("should return 403 for a non-admin", async () => {
    const user = await registerUser(app);
    expectError(await upload(PNG, "image/png", user.token), 403, "FORBIDDEN");
  });

  it("should return 404 EVENT_NOT_FOUND for an unknown event, and store nothing", async () => {
    expectError(await upload(PNG, "image/png", admin.token, "00000000-0000-4000-8000-000000000000"), 404, "EVENT_NOT_FOUND");
    expect(storage.objects.size).toBe(0);
  });

  it("should return 503 STORAGE_UNAVAILABLE when no storage is configured", async () => {
    const bare = buildTestApp({ pool });
    const res = await request(bare.app).put(`/api/events/${eventId}/image`).set(bearer(admin.token)).set("Content-Type", "image/png").send(PNG);
    expectError(res, 503, "STORAGE_UNAVAILABLE");
  });
});
