import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isAdmin, unauthorized } from "@/infra/admin-auth";
import { getQuickBooksOAuth } from "@/infra/container";
import { readEnv } from "@/infra/env";
import { signState, STATE_COOKIE, STATE_COOKIE_OPTIONS } from "@/infra/quickbooks/oauth-state";

export async function GET(request: NextRequest): Promise<Response> {
  if (!isAdmin(request.headers)) return unauthorized();

  const state = randomUUID();
  const response = NextResponse.redirect(getQuickBooksOAuth().authorizeUrl(state));
  response.cookies.set(STATE_COOKIE, signState(state, readEnv("TOKEN_ENCRYPTION_KEY")), STATE_COOKIE_OPTIONS);
  return response;
}
