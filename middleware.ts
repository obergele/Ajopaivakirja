import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

export async function middleware(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (await verifySessionToken(token)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/kirjaudu";
  url.search = "";
  return NextResponse.redirect(url);
}

/**
 * Everything is protected except the login screen and static assets. Server
 * Actions verify the session themselves as well, so this is the outer lock
 * rather than the only one.
 */
export const config = {
  matcher: [
    "/((?!kirjaudu|_next/static|_next/image|favicon.ico|robots.txt|manifest.webmanifest|icon-|apple-touch-icon).*)",
  ],
};
