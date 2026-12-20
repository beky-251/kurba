import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const API_URL = process.env.KURBA_API_URL;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validDate(value: string) {
  return !Number.isNaN(Date.parse(value)) &&
    /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value);
}

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("kurba_admin_session")?.value;

    if (!token) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 },
      );
    }

    if (!API_URL) {
      return NextResponse.json(
        { message: "Admin API is not configured." },
        { status: 503 },
      );
    }

    const incoming = request.nextUrl.searchParams;
    const params = new URLSearchParams();

    const page = Number(incoming.get("page") ?? "1");
    const limit = Number(incoming.get("limit") ?? "20");

    if (!Number.isInteger(page) || page < 1 || page > 100000) {
      return NextResponse.json(
        { message: "Invalid page." },
        { status: 400 },
      );
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return NextResponse.json(
        { message: "Invalid limit." },
        { status: 400 },
      );
    }

    const action = incoming.get("action");
    const businessId = incoming.get("businessId");
    const actorUserId = incoming.get("actorUserId");
    const from = incoming.get("from");
    const to = incoming.get("to");

    if (action) {
      if (action.length > 100) {
        return NextResponse.json(
          { message: "Action filter is too long." },
          { status: 400 },
        );
      }
      params.set("action", action);
    }

    for (const [name, value] of [
      ["businessId", businessId],
      ["actorUserId", actorUserId],
    ] as const) {
      if (value && !UUID_PATTERN.test(value)) {
        return NextResponse.json(
          { message: `Invalid ${name}.` },
          { status: 400 },
        );
      }
      if (value) params.set(name, value);
    }

    if ((from && !to) || (!from && to)) {
      return NextResponse.json(
        { message: "Both from and to dates are required." },
        { status: 400 },
      );
    }

    if (from && to) {
      if (!validDate(from) || !validDate(to)) {
        return NextResponse.json(
          { message: "Invalid date range." },
          { status: 400 },
        );
      }

      if (new Date(from).getTime() > new Date(to).getTime()) {
        return NextResponse.json(
          { message: "The start date must not be after the end date." },
          { status: 400 },
        );
      }

      params.set("from", from);
      params.set("to", to);
    }

    params.set("page", String(page));
    params.set("limit", String(limit));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(
        `${API_URL}/api/admin/audit-logs?${params.toString()}`,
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
