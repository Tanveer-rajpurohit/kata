import { type NextRequest, NextResponse } from "next/server";

/** Set once the start screen has been shown; after that "/" goes straight to the app. */
export const WELCOMED_COOKIE = "kata_welcomed";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;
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
 * "/" is the app. A phone that has never seen the start screen is sent to
 * /welcome once; the cookie means returning users and the installed PWA
 * (start_url "/") never see it again. Desktop never sees it.
 */
export function proxy(req: NextRequest) {
  if (CRAWLER_UA.test(req.headers.get("user-agent") ?? "")) return NextResponse.next();
  const isPhone = isMobile(req);
  // The start screen is a phone screen; desktop visitors to /welcome go to the app.
  if (req.nextUrl.pathname === "/welcome") {
    return isPhone ? NextResponse.next() : NextResponse.redirect(new URL("/", req.url));
  }
  if (req.cookies.has(WELCOMED_COOKIE) || !isPhone) return NextResponse.next();

  const res = NextResponse.redirect(new URL("/welcome", req.url));
  res.cookies.set(WELCOMED_COOKIE, "1", { maxAge: ONE_YEAR_SECONDS, sameSite: "lax", path: "/" });
  return res;
}

export const config = { matcher: ["/", "/welcome"] };
