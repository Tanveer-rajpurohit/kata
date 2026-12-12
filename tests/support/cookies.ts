import type { Response } from "supertest";

export const REFRESH_COOKIE = "refresh_token";

// The raw Set-Cookie line for the refresh cookie, or undefined.
export function refreshSetCookie(res: Response): string | undefined {
  const header = res.headers["set-cookie"] as unknown as string[] | undefined;
  return header?.find((line) => line.startsWith(`${REFRESH_COOKIE}=`));
}

// Just "refresh_token=<value>", ready to send back in a Cookie header.
export function refreshCookie(res: Response): string {
  const line = refreshSetCookie(res);
  if (!line) throw new Error(`no ${REFRESH_COOKIE} cookie in response ${res.status}`);
  return line.split(";")[0]!;
}
