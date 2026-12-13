import { type NextRequest, NextResponse } from "next/server";

/** Set when the start screen has been shown; a session cookie, so each new browser session sees it again. */
export const WELCOMED_COOKIE = "kata_welcomed";
/** Non-secret marker the client sets on sign-in (lib/api/client.ts): members skip the start screen. */
export const MEMBER_COOKIE = "kata_member";
const MOBILE_UA = /Mobi|Android|iPhone|iPad/i;
// Googlebot crawls with a phone UA: redirecting it to /welcome would hide "/" from search.
const CRAWLER_UA = /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview/i;

function isMobile(req: NextRequest): boolean {
  // Client hint when the browser sends it (Chromium), user agent otherwise.
  const hint = req.headers.get("sec-ch-ua-mobile");
  if (hint) return hint === "?1";
  return MOBILE_UA.test(req.headers.get("user-agent") ?? "");
}

/**
 * "/" is the app. A signed-out phone is sent to /welcome once per browser
 * session; signed-in members go straight in. Desktop never sees it.
 */
export function proxy(req: NextRequest) {
  if (CRAWLER_UA.test(req.headers.get("user-agent") ?? "")) return NextResponse.next();
  const isPhone = isMobile(req);
  // The start screen is a phone screen; desktop visitors to /welcome go to the app.
  if (req.nextUrl.pathname === "/welcome") {
    return isPhone ? NextResponse.next() : NextResponse.redirect(new URL("/", req.url));
  }
  if (!isPhone || req.cookies.has(WELCOMED_COOKIE) || req.cookies.has(MEMBER_COOKIE)) return NextResponse.next();

  const res = NextResponse.redirect(new URL("/welcome", req.url));
  res.cookies.set(WELCOMED_COOKIE, "1", { sameSite: "lax", path: "/" });
  return res;
}

export const config = { matcher: ["/", "/welcome"] };
