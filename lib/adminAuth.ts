import type { NextRequest } from "next/server";

export const ADMIN_SESSION_COOKIE = "dekuwec_admin_session";

export function isAdminRequest(request: NextRequest): boolean {
  const expectedKey = process.env.ADMIN_SECRET_KEY;
  const sessionKey = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  return Boolean(expectedKey && sessionKey && sessionKey === expectedKey);
}
