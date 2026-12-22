import { NextResponse, type NextRequest } from "next/server";
import { errorDetails } from "@/lib/utils/error.utils";
import { isAdmin, unauthorized } from "@/lib/helpers/admin.helpers";
import { getQboConnections, getQuickBooksOAuth } from "@/lib/services/container";
import { readEnv } from "@/lib/validators/env";
import { matchesState, STATE_COOKIE, STATE_COOKIE_OPTIONS } from "@/lib/services/quickbooks/oauthState";

export async function GET(request: NextRequest): Promise<Response> {
  if (!isAdmin(request.headers)) return unauthorized();

  const params = request.nextUrl.searchParams;
  const cookie = request.cookies.get(STATE_COOKIE)?.value;
  if (!matchesState(cookie, params.get("state"), readEnv("TOKEN_ENCRYPTION_KEY"))) {
    return new Response("This authorization link is not valid anymore. Start again from the admin page.", {
      status: 400,
    });
  }

  const code = params.get("code");
  // The company id becomes part of the API path, so only digits are accepted.
  const realmId = params.get("realmId");
  if (!code || !realmId || !/^\d+$/.test(realmId)) {
    return new Response("QuickBooks did not authorize the connection.", { status: 400 });
  }

  try {
    const tokens = await getQuickBooksOAuth().exchangeCode(code);
    await getQboConnections().connect({ realmId, ...tokens });
  } catch (error) {
    console.error(JSON.stringify({ event: "qbo_connect_failed", ...errorDetails(error) }));
    return new Response("Could not connect to QuickBooks. Try again from the admin page.", { status: 502 });
  }

  const response = NextResponse.redirect(new URL("/admin", request.url));
  response.cookies.set(STATE_COOKIE, "", { ...STATE_COOKIE_OPTIONS, maxAge: 0 });
  return response;
}
