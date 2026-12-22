import { Webhook, WebhookVerificationError } from "standardwebhooks";
import { safeEqual } from "@/lib/utils/crypto.utils";

export const SECRET_HEADER = "x-webhook-secret";
const SIGNATURE_HEADERS = ["webhook-id", "webhook-timestamp", "webhook-signature"];

export function isAuthenticWebhook(
  rawBody: string,
  headers: Headers,
  { webhookSecret, clientSecret }: { webhookSecret: string; clientSecret: string },
): boolean {
  if (!safeEqual(headers.get(SECRET_HEADER) ?? "", webhookSecret)) return false;

  // The docs do not say whether webhooks created with store-level API accounts are signed, so a delivery
  // without signature headers is accepted on the secret header alone. A signature that is sent must be valid.
  if (!SIGNATURE_HEADERS.some((name) => headers.has(name))) return true;

  try {
    new Webhook(Buffer.from(clientSecret).toString("base64")).verify(rawBody, Object.fromEntries(headers), {
      jsonParse: false,
    });
    return true;
  } catch (error) {
    if (error instanceof WebhookVerificationError) return false;
    throw error;
  }
}
