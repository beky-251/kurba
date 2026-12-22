import { NextRequest, NextResponse } from "next/server";
import { hasValidRequestOrigin } from "@/lib/request-security";


const SESSION_COOKIE = "kurba_admin_session";

export async function POST(request: NextRequest) {
  if (!hasValidRequestOrigin(request)) {
    return NextResponse.json(
      { message: "Invalid request origin." },
      { status: 403 },
    );
  }
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Invalid request." },
      { status: 400 },
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { message: "Invalid request." },
      { status: 400 },
    );
  }

  const { email, password } = body as {
    email?: unknown;
    password?: unknown;
  };

  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return NextResponse.json(
      { message: "Email and password are required." },
      { status: 400 },
    );
  }

  const apiUrl = process.env.KURBA_API_URL?.replace(/\/+$/, "");

  if (!apiUrl) {
    return NextResponse.json(
      { message: "Backend configuration is unavailable." },
      { status: 503 },
    );
  }

  let backendResponse: Response;

  try {
    backendResponse = await fetch(`${apiUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return NextResponse.json(
      { message: "Unable to reach the authentication service." },
      { status: 503 },
    );
  }

  let result: Record<string, unknown>;

  try {
    result = await backendResponse.json();
  } catch {
    return NextResponse.json(
      { message: "The authentication service returned an invalid response." },
      { status: 502 },
    );
  }

  if (!backendResponse.ok) {
    return NextResponse.json(
      { message: "Login failed. Check your credentials and email verification." },
      { status: backendResponse.status === 401 ? 401 : 400 },
    );
  }

  const user = result.user as
    | { id?: unknown; email?: unknown; platformRole?: unknown }
    | undefined;

  if (
    !user ||
    typeof user.id !== "string" ||
    typeof user.email !== "string" ||
    typeof result.accessToken !== "string" ||
    user.platformRole !== "SUPER_ADMIN"
  ) {
    return NextResponse.json(
      { message: "Access denied. Super Administrator privileges are required." },
      { status: 403 },
    );
  }

  const expiresIn =
    typeof result.expiresIn === "number" ? result.expiresIn : 900;

  const response = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      platformRole: user.platformRole,
    },
  });

  response.cookies.set(SESSION_COOKIE, result.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(1, Math.min(expiresIn, 900)),
  });

  return response;
}

