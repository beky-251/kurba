import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { hasValidRequestOrigin } from "@/lib/request-security";

const SESSION_COOKIE = "kurba_admin_session";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_FIELDS = [
  "name",
  "description",
  "priceMonthlyMinor",
  "priceYearlyMinor",
  "maxBranches",
  "maxStaff",
  "maxMonthlyVerifications",
  "trialDays",
  "isActive",
] as const;

function validLimit(value: unknown): boolean {
  return (
    value === null ||
    (typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= 2147483647)
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ planId: string }> },
) {
  try {
    if (!hasValidRequestOrigin(request)) {
      return NextResponse.json(
        { message: "Invalid request origin." },
        { status: 403 },
      );
    }
    const { planId } = await context.params;

    if (!UUID_PATTERN.test(planId)) {
      return NextResponse.json(
        { message: "Invalid plan ID." },
        { status: 400 },
      );
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { message: "Authentication required." },
        { status: 401 },
      );
    }

    let parsed: unknown;

    try {
    if (!hasValidRequestOrigin(request)) {
      return NextResponse.json(
        { message: "Invalid request origin." },
        { status: 403 },
      );
    }
      parsed = await request.json();
    } catch {
      return NextResponse.json(
        { message: "Invalid JSON request." },
        { status: 400 },
      );
    }

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return NextResponse.json(
        { message: "Invalid plan update request." },
        { status: 400 },
      );
    }

    const body = parsed as Record<string, unknown>;
    const suppliedFields = Object.keys(body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some(
        (field) =>
          !ALLOWED_FIELDS.includes(
            field as (typeof ALLOWED_FIELDS)[number],
          ),
      )
    ) {
      return NextResponse.json(
        { message: "Invalid or empty plan update." },
        { status: 400 },
      );
    }

    const payload: Record<string, unknown> = {};

    if ("name" in body) {
      if (
        typeof body.name !== "string" ||
        !body.name.trim() ||
        body.name.trim().length > 100
      ) {
        return NextResponse.json(
          { message: "Plan name must contain 1–100 characters." },
          { status: 400 },
        );
      }
      payload.name = body.name.trim();
    }

    if ("description" in body) {
      if (
        body.description !== null &&
        (typeof body.description !== "string" ||
          body.description.length > 5000)
      ) {
        return NextResponse.json(
          { message: "Description cannot exceed 5000 characters." },
          { status: 400 },
        );
      }
      payload.description =
        typeof body.description === "string"
          ? body.description.trim()
          : null;
    }

    for (const field of ["priceMonthlyMinor", "priceYearlyMinor"] as const) {
      if (field in body) {
        const value = body[field];
        if (
          value !== null &&
          (typeof value !== "string" || !/^\d{1,15}$/.test(value))
        ) {
          return NextResponse.json(
            { message: "Prices must be valid non-negative minor-unit amounts." },
            { status: 400 },
          );
        }
        payload[field] = value;
      }
    }

    for (const field of [
      "maxBranches",
      "maxStaff",
      "maxMonthlyVerifications",
    ] as const) {
      if (field in body) {
        if (!validLimit(body[field])) {
          return NextResponse.json(
            { message: "Usage limits must be non-negative whole numbers or unconfigured." },
            { status: 400 },
          );
        }
        payload[field] = body[field];
      }
    }

    if ("trialDays" in body) {
      if (
        typeof body.trialDays !== "number" ||
        !Number.isInteger(body.trialDays) ||
        body.trialDays < 0 ||
        body.trialDays > 365
      ) {
        return NextResponse.json(
          { message: "Trial duration must be between 0 and 365 days." },
          { status: 400 },
        );
      }
      payload.trialDays = body.trialDays;
    }

    if ("isActive" in body) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          { message: "Plan status must be active or inactive." },
          { status: 400 },
        );
      }
      payload.isActive = body.isActive;
    }

    const apiUrl = process.env.KURBA_API_URL;

    if (!apiUrl) {
      return NextResponse.json(
        { message: "Backend API configuration is unavailable." },
        { status: 503 },
      );
    }

    const response = await fetch(
      `${apiUrl.replace(/\/+$/, "")}/api/admin/plans/${planId}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );

    const responseText = await response.text();
    let responseData: unknown;

    try {
    if (!hasValidRequestOrigin(request)) {
      return NextResponse.json(
        { message: "Invalid request origin." },
        { status: 403 },
      );
    }
      responseData = responseText ? JSON.parse(responseText) : {};
    } catch {
      responseData = {
        message: response.ok
          ? "Plan updated."
          : "The backend could not update the plan.",
      };
    }

    return NextResponse.json(responseData, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "The plan service is temporarily unavailable." },
      { status: 503 },
    );
  }
}

