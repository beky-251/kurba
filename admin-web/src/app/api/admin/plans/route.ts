import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "kurba_admin_session";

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

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? "";
  const page = params.get("page") ?? "1";
  const limit = params.get("limit") ?? "20";

  if (search.length > 100) {
    return NextResponse.json(
      { message: "Search query is too long." },
      { status: 400 },
    );
  }

  if (
    !/^[1-9]\d{0,5}$/.test(page) ||
    Number(page) > 100000 ||
    !/^(?:[1-9]|[1-9]\d|100)$/.test(limit)
  ) {
    return NextResponse.json(
      { message: "Invalid pagination parameters." },
      { status: 400 },
    );
  }

  const query = new URLSearchParams({ page, limit });

  if (search.trim()) query.set("search", search.trim());

  try {
    const backendResponse = await fetch(
      `${apiUrl}/api/admin/plans?${query.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );

    const result = await backendResponse.json().catch(() => ({
      message: "Invalid response from plans API.",
    }));

    return NextResponse.json(result, {
      status: backendResponse.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "Unable to retrieve plans." },
      { status: 503 },
    );
  }
}