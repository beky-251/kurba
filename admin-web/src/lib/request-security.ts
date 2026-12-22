import { NextRequest } from "next/server";

export function hasValidRequestOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");

  return Boolean(origin && origin === request.nextUrl.origin);
}
