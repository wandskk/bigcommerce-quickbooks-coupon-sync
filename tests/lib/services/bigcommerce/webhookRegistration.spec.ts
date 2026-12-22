import { describe, expect, it } from "vitest";
import { fakeFetch } from "@/tests/helpers/fakeFetch";
import { registerWebhooks } from "@/lib/services/bigcommerce/webhookRegistration";

const HOOKS = "https://api.bigcommerce.com/stores/abc123/v3/hooks";
const DESTINATION = "https://app.example.com/api/webhooks/bigcommerce";

const list = (...data: object[]) => Response.json({ data, meta: {} });
const saved = (id: number) => Response.json({ data: { id, is_active: true }, meta: {} });

function run(publicUrl: string, ...responses: Response[]) {
  const { fetch, calls } = fakeFetch(...responses);
  const result = registerWebhooks(
    { storeHash: "abc123", accessToken: "test-token", fetch },
    { publicUrl, webhookSecret: "test-webhook-secret" },
  );
  return { result, calls };
}

const body = (scope: string) => ({
  scope,
  destination: DESTINATION,
  is_active: true,
  headers: { "x-webhook-secret": "test-webhook-secret" },
});

describe("registerWebhooks", () => {
  it("creates both webhooks with the secret header", async () => {
    const { result, calls } = run("https://app.example.com/", list(), saved(1), list(), saved(2));

    await expect(result).resolves.toEqual([
      { id: 1, isActive: true },
      { id: 2, isActive: true },
    ]);
    expect(calls.map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${HOOKS}?scope=store%2Forder%2Fcreated`,
      `POST ${HOOKS}`,
      `GET ${HOOKS}?scope=store%2Forder%2FstatusUpdated`,
      `POST ${HOOKS}`,
    ]);
    expect(calls[1].body).toEqual(body("store/order/created"));
    expect(calls[3].body).toEqual(body("store/order/statusUpdated"));
    expect(calls[1].headers.get("Content-Type")).toBe("application/json");
  });

  it("updates only the webhook with the same destination and never touches another one", async () => {
    const other = { id: 7, destination: "https://erp.example.com/hook" };
    const current = { id: 8, destination: DESTINATION };
    const { result, calls } = run("https://app.example.com", list(other, current), saved(8), list(other), saved(9));

    await result;

    expect(calls[1]).toMatchObject({ method: "PUT", url: `${HOOKS}/8`, body: body("store/order/created") });
    expect(calls[3]).toMatchObject({ method: "POST", url: HOOKS, body: body("store/order/statusUpdated") });
  });

  it.each(["http://app.example.com", "https://app.example.com:8443", "app.example.com"])(
    "refuses %s before calling the API",
    async (publicUrl) => {
      const { result, calls } = run(publicUrl);

      await expect(result).rejects.toThrow("https URL on port 443");
      expect(calls).toHaveLength(0);
    },
  );
});
