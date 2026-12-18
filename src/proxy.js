import { NextResponse } from "next/server";
import { canAccessRoute, getDefaultHomeForRole } from "@/lib/rbac";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/session-token";

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const secret = process.env.AUTH_SECRET || "";
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token, secret);

  // Root URL goes directly to staff login (or default portal if signed in)
  if (pathname === "/") {
    const target = session
      ? getDefaultHomeForRole(session.role)
      : "/admin/login";
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Redirect already authenticated staff away from /admin/login
  if (pathname === "/admin/login") {
    if (session) {
      const target = getDefaultHomeForRole(session.role);
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  // API endpoints checked by proxy return JSON 401/403 (Route Handlers also check DB)
  if (pathname.startsWith("/api/")) {
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
    return NextResponse.next();
  }

  // Protected UI pages (/admin/* and /kitchen/*)
  if (!session) {
    const loginUrl = new URL("/admin/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!canAccessRoute(session.role, pathname)) {
    const fallback = getDefaultHomeForRole(session.role);
    const redirectUrl = new URL(fallback, request.url);
    redirectUrl.searchParams.set("denied", "1");
    return NextResponse.redirect(redirectUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/admin/:path*",
    "/kitchen/:path*",
    "/api/users/:path*",
    "/api/settings/:path*",
    "/api/dashboard/:path*",
    "/api/categories/:path*",
    "/api/products/:path*",
    "/api/add-ons/:path*",
    "/api/uploads/:path*",
    "/api/tables/:path*",
    "/api/payments/:path*",
    "/api/kitchen/:path*",
    "/api/reports/:path*",
  ],
};
