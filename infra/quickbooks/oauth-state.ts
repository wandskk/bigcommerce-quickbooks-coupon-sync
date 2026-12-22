// The OAuth state travels twice: in the URL sent to Intuit and, signed, in a cookie of the admin's browser.
// The callback accepts only a state whose signed copy it gets back.
import { createHmac } from "node:crypto";
import { safeEqual } from "@/lib/utils/crypto.utils";

export const STATE_COOKIE = "qbo_oauth_state";
export const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  // Lax, not strict: the cookie has to come back on the redirect from Intuit.
  sameSite: "lax",
  path: "/api/quickbooks",
  maxAge: 10 * 60,
} as const;

export function signState(state: string, key: Buffer): string {
  // The label keeps this signature apart from any other use of the key.
  return `${state}.${createHmac("sha256", key).update(`qbo-oauth-state:${state}`).digest("base64url")}`;
}

export function matchesState(cookie: string | undefined, state: string | null, key: Buffer): boolean {
  return Boolean(cookie && state) && safeEqual(cookie ?? "", signState(state ?? "", key));
}
