import { z } from "zod";

export const ORDER_SCOPES = ["store/order/created", "store/order/statusUpdated"] as const;

const payloadSchema = z.object({
  scope: z.enum(ORDER_SCOPES),
  data: z.object({ type: z.literal("order"), id: z.number().int().positive() }),
});

export type WebhookPayload =
  | { ok: true; orderId: number }
  | { ok: false; reason: "INVALID_JSON" | "INVALID_PAYLOAD" };

export function parseWebhookPayload(rawBody: string): WebhookPayload {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { ok: false, reason: "INVALID_JSON" };
  }
  const payload = payloadSchema.safeParse(json);
  return payload.success ? { ok: true, orderId: payload.data.data.id } : { ok: false, reason: "INVALID_PAYLOAD" };
}
