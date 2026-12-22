import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { hasValidRequestOrigin } from "@/lib/request-security";

const SESSION_COOKIE = "kurba_admin_session";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ paymentId: string }> },
) {
  try {
    if (!hasValidRequestOrigin(request)) {
      return NextResponse.json(
        { message: "Invalid request origin." },
        { status: 403 },
      );
    }
    const { paymentId } = await context.params;

    if (!UUID_PATTERN.test(paymentId)) {
      return NextResponse.json(
        { message: "Invalid billing payment ID." },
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
        { message: "Invalid payment review request." },
        { status: 400 },
      );
    }

    const body = parsed as Record<string, unknown>;
    const suppliedFields = Object.keys(body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some(
        (field) => field !== "action" && field !== "reasonCode",
      )
    ) {
      return NextResponse.json(
        { message: "Invalid payment review fields." },
        { status: 400 },
      );
    }

    if (body.action !== "CONFIRM" && body.action !== "REJECT") {
      return NextResponse.json(
        { message: "A valid review action is required." },
        { status: 400 },
      );
    }

    const payload: Record<string, unknown> = {
      action: body.action,
    };

    if ("reasonCode" in body) {
      if (
        typeof body.reasonCode !== "string" ||
        !/^[A-Z0-9_]{1,100}$/.test(body.reasonCode)
      ) {
        return NextResponse.json(
          { message: "Invalid review reason code." },
          { status: 400 },
        );
      }

      payload.reasonCode = body.reasonCode;
    }

    const apiUrl = process.env.KURBA_API_URL?.replace(/\/+$/, "");

    if (!apiUrl) {
      return NextResponse.json(
        { message: "Backend API configuration is unavailable." },
        { status: 503 },
      );
    }

    const response = await fetch(
      `${apiUrl}/api/admin/billing-payments/${paymentId}/review`,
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
          ? "Payment review completed."
          : "The backend could not complete the payment review.",
      };
    }

    return NextResponse.json(responseData, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "The payment review service is temporarily unavailable." },
      { status: 503 },
    );
  }
}

