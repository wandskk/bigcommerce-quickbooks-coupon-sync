import { describe, expect, it } from "vitest";
import { parseWebhookPayload } from "@/lib/validators/webhook";

const payload = (overrides: object = {}) =>
  JSON.stringify({
    store_id: "1025646",
    producer: "stores/abc123",
    scope: "store/order/created",
    data: { type: "order", id: 120 },
    hash: "dd70c0976e06b67aaf671e73f49dcb79230ebf9d",
    ...overrides,
  });

describe("parseWebhookPayload", () => {
  it.each(["store/order/created", "store/order/statusUpdated"])("returns the order id of %s", (scope) => {
    expect(parseWebhookPayload(payload({ scope }))).toEqual({ ok: true, orderId: 120 });
  });

  it("rejects a body that is not JSON", () => {
    expect(parseWebhookPayload("order 120")).toEqual({ ok: false, reason: "INVALID_JSON" });
  });

  it.each([
    ["another scope", payload({ scope: "store/product/created" })],
    ["another data type", payload({ data: { type: "product", id: 120 } })],
    ["a text id", payload({ data: { type: "order", id: "120" } })],
    ["a zero id", payload({ data: { type: "order", id: 0 } })],
    ["no data", payload({ data: undefined })],
    ["null", "null"],
  ])("rejects %s", (_, body) => {
    expect(parseWebhookPayload(body)).toEqual({ ok: false, reason: "INVALID_PAYLOAD" });
  });
});
