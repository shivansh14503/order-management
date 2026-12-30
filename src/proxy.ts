import { NextResponse, type NextRequest } from "next/server";
import { areaForPath } from "@/lib/roles";

// Optimistic check only: bounce visitors with no session cookie away from the
// signed-in areas. The real check (valid session, active user, right role)
// runs on the server in src/lib/auth.ts for every page and action.
const SESSION_COOKIE = "snobite_portal_session";

export function proxy(request: NextRequest) {
  const area = areaForPath(request.nextUrl.pathname);
  if (area && !request.cookies.has(SESSION_COOKIE)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/portal/:path*", "/onboarding/:path*"],
};
