import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { hasValidRequestOrigin } from "@/lib/request-security";


const SESSION_COOKIE = "kurba_admin_session";

const EVIDENCE_TYPES = [
  "OFFICIAL_PROVIDER_CHANNEL",
  "IN_PERSON_PROVIDER_VERIFICATION",
  "AUTHENTICATED_OFFICIAL_DOCUMENT",
] as const;

type ReviewAction = "APPROVE" | "REJECT";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ accountId: string }> },
) {
  try {
    if (!hasValidRequestOrigin(request)) {
      return NextResponse.json(
        { message: "Invalid request origin." },
        { status: 403 },
      );
    }
    const { accountId } = await context.params;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        accountId,
      )
    ) {
      return NextResponse.json(
        { message: "Invalid merchant account ID." },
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

    let body: Record<string, unknown>;

    try {
    if (!hasValidRequestOrigin(request)) {
      return NextResponse.json(
        { message: "Invalid request origin." },
        { status: 403 },
      );
    }
      const parsed: unknown = await request.json();

      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return NextResponse.json(
          { message: "Invalid review request." },
          { status: 400 },
        );
      }

      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { message: "Invalid JSON request." },
        { status: 400 },
      );
    }

    const action = body.action;

    if (action !== "APPROVE" && action !== "REJECT") {
      return NextResponse.json(
        { message: "A valid review action is required." },
        { status: 400 },
      );
    }

    const reviewAction = action as ReviewAction;
    const evidenceType = body.evidenceType;
    const evidenceReference =
      typeof body.evidenceReference === "string"
        ? body.evidenceReference.trim()
        : undefined;
    const reasonCode =
      typeof body.reasonCode === "string"
        ? body.reasonCode.trim()
        : undefined;
    const notes = typeof body.notes === "string" ? body.notes.trim() : undefined;

    if (reviewAction === "APPROVE") {
      if (
        typeof evidenceType !== "string" ||
        !EVIDENCE_TYPES.includes(
          evidenceType as (typeof EVIDENCE_TYPES)[number],
        ) ||
        !evidenceReference ||
        evidenceReference.length > 500 ||
        !/^(?!.*\d{8})[A-Za-z0-9][A-Za-z0-9._:/-]{0,499}$/.test(
          evidenceReference,
        )
      ) {
        return NextResponse.json(
          {
            message:
              "Approval requires a valid evidence type and independently verified evidence reference.",
          },
          { status: 400 },
        );
      }
    }

    if (
      reviewAction === "REJECT" &&
      reasonCode !== undefined &&
      (!/^[A-Z0-9_]+$/.test(reasonCode) || reasonCode.length > 100)
    ) {
      return NextResponse.json(
        { message: "Invalid rejection reason code." },
        { status: 400 },
      );
    }

    if (notes !== undefined && notes.length > 1000) {
      return NextResponse.json(
        { message: "Review notes cannot exceed 1000 characters." },
        { status: 400 },
      );
    }

    const apiUrl = process.env.KURBA_API_URL;

    if (!apiUrl) {
      return NextResponse.json(
        { message: "Backend API configuration is unavailable." },
        { status: 503 },
      );
    }

    const payload: Record<string, unknown> = {
      action: reviewAction,
    };

    if (reviewAction === "APPROVE") {
      payload.evidenceType = evidenceType;
      payload.evidenceReference = evidenceReference;
    }

    if (reviewAction === "REJECT" && reasonCode) {
      payload.reasonCode = reasonCode;
    }

    if (notes) {
      payload.notes = notes;
    }

    const response = await fetch(
      `${apiUrl.replace(/\/+$/, "")}/api/admin/merchant-accounts/${accountId}/review`,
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
          ? "Review completed."
          : "The backend could not complete the review.",
      };
    }

    return NextResponse.json(responseData, {
      status: response.status,
    });
  } catch {
    return NextResponse.json(
      { message: "The review service is temporarily unavailable." },
      { status: 503 },
    );
  }
}
