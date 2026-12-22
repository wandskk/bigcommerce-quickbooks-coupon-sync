import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isAuthenticWebhook } from "@/lib/services/bigcommerce/webhookVerifier";

const SECRETS = { webhookSecret: "test-webhook-secret", clientSecret: "test-client-secret" };
const BODY = '{"scope":"store/order/created","data":{"type":"order","id":120}}';

const nowInSeconds = () => Math.floor(Date.now() / 1000);

function signed({ body = BODY, key = SECRETS.clientSecret, timestamp = nowInSeconds() } = {}) {
  const signature = createHmac("sha256", key).update(`msg_1.${timestamp}.${body}`).digest("base64");
  return {
    "x-webhook-secret": SECRETS.webhookSecret,
    "webhook-id": "msg_1",
    "webhook-timestamp": String(timestamp),
    "webhook-signature": `v1,${signature}`,
  };
}

const verify = (headers: Record<string, string>, body = BODY) =>
  isAuthenticWebhook(body, new Headers(headers), SECRETS);

describe("isAuthenticWebhook", () => {
  it("accepts the secret header alone", () => {
    expect(verify({ "x-webhook-secret": SECRETS.webhookSecret })).toBe(true);
  });

  it.each([
    ["missing", {}],
    ["wrong", { "x-webhook-secret": "test-webhook-secreT" }],
    ["shorter", { "x-webhook-secret": "test" }],
  ])("rejects a %s secret header", (_, headers: Record<string, string>) => {
    expect(verify(headers)).toBe(false);
  });

  it("accepts a valid signature over the raw body", () => {
    expect(verify(signed())).toBe(true);
  });

  it("rejects a valid signature without the secret header", () => {
    const headers: Record<string, string> = signed();
    delete headers["x-webhook-secret"];

    expect(verify(headers)).toBe(false);
  });

  it("rejects a signature made with another key", () => {
    expect(verify(signed({ key: "another-secret" }))).toBe(false);
  });

  it("rejects a body that changed after signing", () => {
    expect(verify(signed(), `${BODY} `)).toBe(false);
  });

  it("rejects an old timestamp", () => {
    expect(verify(signed({ timestamp: nowInSeconds() - 3600 }))).toBe(false);
  });

  it("rejects an incomplete set of signature headers", () => {
    expect(verify({ "x-webhook-secret": SECRETS.webhookSecret, "webhook-signature": "v1,abc" })).toBe(false);
  });
});
