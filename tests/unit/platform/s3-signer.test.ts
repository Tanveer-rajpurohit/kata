import { describe, expect, it } from "vitest";
import { signS3Request, EMPTY_PAYLOAD_SHA256 } from "../../../apps/api/src/lib/storage/s3-signer.js";

// The worked example from the AWS S3 docs ("Signature Calculations for the
// Authorization Header", GET Object): same inputs must give the same signature.
describe("signS3Request (SigV4)", () => {
  it("should reproduce the AWS documented GET Object signature", () => {
    const signed = signS3Request({
      method: "GET",
      url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"),
      headers: { range: "bytes=0-9" },
      payloadSha256: EMPTY_PAYLOAD_SHA256,
      credentials: { accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" },
      region: "us-east-1",
      now: new Date("2013-05-24T00:00:00Z"),
    });

    expect(signed.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request," +
        "SignedHeaders=host;range;x-amz-content-sha256;x-amz-date," +
        "Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
    );
    expect(signed.headers["x-amz-date"]).toBe("20130524T000000Z");
  });

  it("should percent-encode each path segment but keep the slashes", () => {
    const signed = signS3Request({
      method: "PUT",
      url: new URL("http://localhost:9000/kata-media/events/a b/photo.png"),
      headers: {},
      payloadSha256: EMPTY_PAYLOAD_SHA256,
      credentials: { accessKeyId: "k", secretAccessKey: "s" },
      region: "us-east-1",
      now: new Date("2026-12-12T00:00:00Z"),
    });
    expect(signed.canonicalRequest.split("\n")[1]).toBe("/kata-media/events/a%20b/photo.png");
  });
});
