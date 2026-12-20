import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("kurba_admin_session")?.value;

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

    const response = await fetch(`${apiUrl}/api/admin/providers`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const result = await response.json().catch(() => ({
      message: "Invalid response from admin API.",
    }));

    return NextResponse.json(result, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "Unable to retrieve providers." },
      { status: 503 },
    );
  }
}
