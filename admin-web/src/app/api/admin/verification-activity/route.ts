import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const API_URL = process.env.KURBA_API_URL;

const allowedStatuses = [
  "SUCCESS",
  "PENDING",
  "MISMATCH",
  "DUPLICATE",
  "NOT_FOUND",
  "UNAVAILABLE",
  "FAILED",
];

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("kurba_admin_session")?.value;

    if (!token) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    if (!API_URL) {
      return NextResponse.json(
        { message: "Admin API is not configured." },
        { status: 503 },
      );
    }

    const params = new URLSearchParams();
    const status = request.nextUrl.searchParams.get("status");
    const search = request.nextUrl.searchParams.get("search");
    const page = request.nextUrl.searchParams.get("page") ?? "1";
    const limit = request.nextUrl.searchParams.get("limit") ?? "20";

    if (status) {
      if (!allowedStatuses.includes(status)) {
        return NextResponse.json({ message: "Invalid status." }, { status: 400 });
      }
      params.set("status", status);
    }

    if (search) {
      if (search.length > 100) {
        return NextResponse.json({ message: "Search is too long." }, { status: 400 });
      }
      params.set("search", search);
    }

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 100000) {
      return NextResponse.json({ message: "Invalid page." }, { status: 400 });
    }

    if (!Number.isInteger(limitNumber) || limitNumber < 1 || limitNumber > 100) {
      return NextResponse.json({ message: "Invalid limit." }, { status: 400 });
    }

    params.set("page", String(pageNumber));
    params.set("limit", String(limitNumber));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/verification-activity?${params.toString()}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        },
      );

      const body = await response.json().catch(() => ({
        message: "Invalid response from admin API.",
      }));

      return NextResponse.json(body, {
        status: response.status,
        headers: { "Cache-Control": "no-store" },
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return NextResponse.json(
      { message: "Unable to reach the admin API." },
      { status: 503 },
    );
  }
}
