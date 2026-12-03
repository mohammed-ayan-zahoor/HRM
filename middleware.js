import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

const SECRET = process.env.NEXTAUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : "default_hrm_secret_key_12345");

export async function middleware(req) {
  const { pathname } = req.nextUrl;

  if (process.env.NODE_ENV === "production" && !SECRET) {
    return NextResponse.json({ error: "Server misconfiguration: NEXTAUTH_SECRET is not set" }, { status: 500 });
  }

  // Public routes: login page, NextAuth endpoints, biometric ADMS push & webhook, static assets
  if (
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/iclock") ||
    pathname.startsWith("/api/v1/hr/attendance/biometric") ||
    (pathname.startsWith("/dev/ui") && process.env.NODE_ENV !== "production") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const token = await getToken({ req, secret: SECRET });
  if (!token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/dashboard", "/profile", "/admin/:path*", "/dev/:path*", "/api/v1/:path*"],
};
