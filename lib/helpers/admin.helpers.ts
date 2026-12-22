// HTTP Basic with one password; the user name is ignored. Every admin page, route and server action checks it
// itself, so that none of them depends on a proxy matcher to stay closed.
import { safeEqual } from "@/lib/utils/crypto.utils";
import { readEnv } from "@/lib/validators/env";

const BASIC = "Basic ";

export function isAdmin(headers: Headers): boolean {
  const authorization = headers.get("authorization") ?? "";
  if (!authorization.startsWith(BASIC)) return false;
  const credentials = Buffer.from(authorization.slice(BASIC.length), "base64").toString("utf8");
  const separator = credentials.indexOf(":");
  return separator >= 0 && safeEqual(credentials.slice(separator + 1), readEnv("ADMIN_PASSWORD"));
}

export function unauthorized(): Response {
  return new Response(null, { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Admin", charset="UTF-8"' } });
}
