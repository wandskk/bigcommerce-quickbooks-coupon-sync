import { describe, expect, it } from "vitest";
import { BigCommerceError } from "@/lib/services/bigcommerce/api";
import { BigCommerceOrders } from "@/lib/services/bigcommerce/orders";
import { fakeFetch } from "@/tests/helpers/fakeFetch";

const ORDER = { id: 120, status_id: 11 };
const BASE = "https://api.bigcommerce.com/stores/abc123/v2/orders/120";

function setup(...responses: Response[]) {
  const { fetch, calls } = fakeFetch(...responses);
  const orders = new BigCommerceOrders({ storeHash: "abc123", accessToken: "test-token", fetch });
  return { orders, calls };
}

const coupons = (...codes: (string | null)[]) => Response.json(codes.map((code) => ({ code, discount: 0 })));

describe("BigCommerceOrders", () => {
  it("reads the order and its coupons with the auth headers and a timeout", async () => {
    const { orders, calls } = setup(Response.json(ORDER), coupons("SAVE10"));

    await expect(orders.get(120)).resolves.toEqual({ id: 120, statusId: 11, couponCodes: ["SAVE10"] });
    expect(calls.map((call) => call.url)).toEqual([BASE, `${BASE}/coupons?page=1&limit=50`]);
    for (const call of calls) {
      expect(call.method).toBe("GET");
      expect(call.headers.get("X-Auth-Token")).toBe("test-token");
      expect(call.headers.get("Accept")).toBe("application/json");
      expect(call.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it("returns null when the order does not exist", async () => {
    const { orders, calls } = setup(new Response("[]", { status: 404 }));

    await expect(orders.get(120)).resolves.toBeNull();
    expect(calls).toHaveLength(1);
  });

  it.each([
    ["204", new Response(null, { status: 204 })],
    ["an empty body", new Response("", { status: 200 })],
    ["an empty list", Response.json([])],
  ])("treats %s as no coupons", async (_, response) => {
    const { orders } = setup(Response.json(ORDER), response);

    await expect(orders.get(120)).resolves.toMatchObject({ couponCodes: [] });
  });

  it("drops null and blank codes and keeps a coupon with zero discount", async () => {
    const { orders } = setup(Response.json(ORDER), coupons(null, "  ", "", "FREESHIP"));

    await expect(orders.get(120)).resolves.toMatchObject({ couponCodes: ["FREESHIP"] });
  });

  it("follows the pages until one is not full", async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => `C${index}`);
    const { orders, calls } = setup(Response.json(ORDER), coupons(...firstPage), coupons("LAST"));

    const order = await orders.get(120);

    expect(order?.couponCodes).toEqual([...firstPage, "LAST"]);
    expect(calls.at(-1)?.url).toBe(`${BASE}/coupons?page=2&limit=50`);
  });

  it("throws an error with service and status, without the response body", async () => {
    const { orders } = setup(Response.json([{ status: 401, message: "secret detail" }], { status: 401 }));

    const error = await orders.get(120).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(BigCommerceError);
    expect(error).toMatchObject({ service: "bigcommerce", status: 401, code: "HTTP_401" });
    expect(String(error)).not.toMatch(/secret detail|test-token/);
  });

  it.each([
    ["not JSON", new Response("<html>", { status: 200 })],
    ["not the expected shape", Response.json({ id: 120 })],
    ["empty", new Response(null, { status: 204 })],
  ])("throws when the order response is %s", async (_, response) => {
    const { orders } = setup(response);

    await expect(orders.get(120)).rejects.toMatchObject({ code: "INVALID_RESPONSE", status: response.status });
  });
});
