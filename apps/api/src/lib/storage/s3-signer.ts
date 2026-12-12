import { createHash, createHmac } from "node:crypto";

/**
 * AWS Signature Version 4 for one S3 request, header style. About 60 lines of
 * node:crypto instead of the 3 MB AWS SDK; MinIO and S3 both accept it.
 * Spec: https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html
 */
export const EMPTY_PAYLOAD_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export interface S3Credentials {
  accessKeyId: string;
  secretAccessKey: string;
}

export interface SignInput {
  method: string;
  url: URL;
  /** Extra headers to sign, lower-case names. host, x-amz-date and x-amz-content-sha256 are added. */
  headers: Record<string, string>;
  payloadSha256: string;
  credentials: S3Credentials;
  region: string;
  now: Date;
}

export interface Signed {
  authorization: string;
  /** Every header that was signed, ready to send (includes host). */
  headers: Record<string, string>;
  canonicalRequest: string;
}

const sha256Hex = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

// RFC 3986 unreserved characters stay; everything else is %XX (S3 rules).
const encode = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export const sha256OfBody = (body: Buffer) => sha256Hex(body);

export function signS3Request(input: SignInput): Signed {
  const amzDate = input.now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${input.region}/s3/aws4_request`;

  const headers: Record<string, string> = {
    ...input.headers,
    host: input.url.host,
    "x-amz-content-sha256": input.payloadSha256,
    "x-amz-date": amzDate,
  };
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const signedHeaders = names.join(";");
  const canonicalHeaders = names.map((h) => `${h}:${String(headers[h]).trim()}\n`).join("");

  // URL already percent-encodes the path; decode each segment and re-encode it the S3 way.
  const path = input.url.pathname.split("/").map((seg) => encode(decodeURIComponent(seg))).join("/") || "/";
  const query = [...input.url.searchParams.entries()]
    .map(([k, v]) => `${encode(k)}=${encode(v)}`)
    .sort()
    .join("&");

  const canonicalRequest = [input.method, path, query, canonicalHeaders, signedHeaders, input.payloadSha256].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${input.credentials.secretAccessKey}`, day);
  const kSigning = hmac(hmac(hmac(kDate, input.region), "s3"), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    authorization: `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope},SignedHeaders=${signedHeaders},Signature=${signature}`,
    headers,
    canonicalRequest,
  };
}
