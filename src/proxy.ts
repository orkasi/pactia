import { NextResponse, type NextRequest } from "next/server";

export const SESSION_COOKIE = "pactia_sid";

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function crossSite(request: NextRequest): boolean {
  if (request.method === "GET" || request.method === "HEAD") return false;
  if (["/api/stripe/webhook", "/api/cron", "/api/auth/apple/callback"].includes(request.nextUrl.pathname)) return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try { return new URL(origin).host !== host; } catch { return true; }
}

export function proxy(request: NextRequest) {
  if (crossSite(request)) return new NextResponse("Cross-site request blocked", { status: 403 });
  if (request.cookies.get(SESSION_COOKIE)) return NextResponse.next();

  const sid = randomToken();
  const headers = new Headers(request.headers);
  const existing = headers.get("cookie");
  headers.set("cookie", `${existing ? existing + "; " : ""}${SESSION_COOKIE}=${sid}`);

  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(SESSION_COOKIE, sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

export const config = {
  matcher: ["/app/:path*", "/api/:path*", "/auth/:path*"],
};
