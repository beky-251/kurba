import { cookies } from "next/headers";
import { NextResponse } from "next/server";

const SESSION_COOKIE = "kurba_admin_session";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (!token) {
    return NextResponse.json(
      { message: "Authentication required." },
      { status: 401 },
    );
  }

  const apiUrl = process.env.KURBA_API_URL?.replace(/\/+$/, "");

  if (!apiUrl) {
    return NextResponse.json(
      { message: "Backend configuration is unavailable." },
      { status: 503 },
    );
  }

  try {
    const backendResponse = await fetch(
      `${apiUrl}/api/admin/dashboard-stats`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );

    const result = await backendResponse.json();

    return NextResponse.json(result, {
      status: backendResponse.status,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { message: "Unable to retrieve dashboard statistics." },
      { status: 503 },
    );
  }
}