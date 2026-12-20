import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "kurba_admin_session";

const ALLOWED_STATUSES = ["PENDING", "ACTIVE", "REJECTED"];

export async function GET(request: NextRequest) {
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

  const requestedStatus = request.nextUrl.searchParams.get("status") ?? "PENDING";
  const page = request.nextUrl.searchParams.get("page") ?? "1";
  const limit = request.nextUrl.searchParams.get("limit") ?? "20";

  if (!ALLOWED_STATUSES.includes(requestedStatus)) {
    return NextResponse.json(
      { message: "Invalid merchant account status." },
      { status: 400 },
    );
  }

  if (
    !/^[1-9]\d{0,5}$/.test(page) ||
    !/^(?:[1-9]|[1-9]\d|100)$/.test(limit)
  ) {
    return NextResponse.json(
      { message: "Invalid pagination parameters." },
      { status: 400 },
    );
  }

  try {
    const backendResponse = await fetch(
      `${apiUrl}/api/admin/merchant-accounts?status=${requestedStatus}&page=${page}&limit=${limit}`,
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
    });
  } catch {
    return NextResponse.json(
      { message: "Unable to retrieve merchant accounts." },
      { status: 503 },
    );
  }
}