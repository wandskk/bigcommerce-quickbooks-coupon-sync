import { after } from "next/server";
import { isAuthenticWebhook } from "@/lib/services/bigcommerce/webhookVerifier";
import { getOrderSyncs, getReconcileOrder } from "@/lib/services/container";
import { reconcileSafely } from "@/lib/services/order/reconcileSafely";
import { errorDetails } from "@/lib/utils/error.utils";
import { readEnv } from "@/lib/validators/env";
import { parseWebhookPayload } from "@/lib/validators/webhook";

export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const secrets = {
    webhookSecret: readEnv("BIGCOMMERCE_WEBHOOK_SECRET"),
    clientSecret: readEnv("BIGCOMMERCE_CLIENT_SECRET"),
  };
  if (!isAuthenticWebhook(rawBody, request.headers, secrets)) return new Response(null, { status: 401 });

  const payload = parseWebhookPayload(rawBody);
  if (!payload.ok) {
    // Answered as received: the same payload would be just as invalid on a retry.
    console.warn(JSON.stringify({ event: "webhook_ignored", reason: payload.reason }));
    return new Response(null);
  }

  const { orderId } = payload;
  // Recorded before answering, so the sweep still finds the order if the reconciliation is cut short.
  try {
    await getOrderSyncs().recordEvent(orderId, new Date());
  } catch (error) {
    console.error(JSON.stringify({ event: "webhook_not_recorded", orderId, ...errorDetails(error) }));
    return new Response(null, { status: 500 });
  }
  after(() => reconcileSafely(getReconcileOrder(), orderId));
  return new Response(null);
}
