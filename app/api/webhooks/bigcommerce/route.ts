import { after } from "next/server";
import { errorDetails } from "@/application/error-details";
import { reconcileSafely } from "@/application/reconcile-safely";
import { parseWebhookPayload } from "@/infra/bigcommerce/webhook-payload";
import { isAuthenticWebhook } from "@/infra/bigcommerce/webhook-verifier";
import { getOrderSyncs, getReconcileOrder } from "@/infra/container";
import { readEnv } from "@/infra/env";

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
