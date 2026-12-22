import { z } from "zod";

export const ORDER_SCOPES = ["store/order/created", "store/order/statusUpdated"] as const;

export const payloadSchema = z.object({
  scope: z.enum(ORDER_SCOPES),
  data: z.object({ type: z.literal("order"), id: z.number().int().positive() }),
});
