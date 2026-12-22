import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isAdmin, unauthorized } from "@/lib/helpers/admin.helpers";
import { getQuickBooksOAuth } from "@/lib/services/container";
import { readEnv } from "@/lib/validators/env";
import { signState, STATE_COOKIE, STATE_COOKIE_OPTIONS } from "@/lib/services/quickbooks/oauthState";

export async function GET(request: NextRequest): Promise<Response> {
  if (!isAdmin(request.headers)) return unauthorized();

  const state = randomUUID();
  const response = NextResponse.redirect(getQuickBooksOAuth().authorizeUrl(state));
  response.cookies.set(STATE_COOKIE, signState(state, readEnv("TOKEN_ENCRYPTION_KEY")), STATE_COOKIE_OPTIONS);
  return response;
}
