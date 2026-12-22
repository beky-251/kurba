import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "kurba_admin_session";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isLoginPage = pathname === "/login";
  const isLoginApi = pathname === "/api/auth/login";
  const isLogoutApi = pathname === "/api/auth/logout";

  if (isLoginApi || isLogoutApi) {
    return NextResponse.next();
  }


  const token = request.cookies.get(SESSION_COOKIE)?.value;

  if (!token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { message: "Authentication required." },
        { status: 401 },
      );
    }

    if (isLoginPage) {
      return NextResponse.next();
    }

    return NextResponse.redirect(new URL("/login", request.url));
  }

  const apiUrl = process.env.KURBA_API_URL?.replace(/\/+$/, "");

  if (!apiUrl) {
    return NextResponse.json(
      { message: "Backend configuration is unavailable." },
      { status: 503 },
    );
  }

  let authorized = false;

  try {
    const response = await fetch(
      `${apiUrl}/api/admin/audit-logs?page=1&limit=1`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );

    authorized = response.ok;
  } catch {
    return NextResponse.json(
      { message: "Unable to validate the administrator session." },
      { status: 503 },
    );
  }

  if (!authorized) {
    if (pathname.startsWith("/api/")) {
      const response = NextResponse.json(
        { message: "Your administrator session is invalid or expired." },
        { status: 401 },
      );

      response.cookies.delete(SESSION_COOKIE);
      return response;
    }

    const response = NextResponse.redirect(
      new URL("/login", request.url),
    );

    response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  if (isLoginPage) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};



