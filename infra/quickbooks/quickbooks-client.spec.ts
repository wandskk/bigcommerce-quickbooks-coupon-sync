import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fakeFetch } from "@/infra/bigcommerce/fake-fetch.spec-helper";
import { QuickBooksClient } from "@/lib/services/quickbooks/client";

const schema = z.object({ ok: z.boolean() });

function setup(environment: "sandbox" | "production", ...responses: Response[]) {
  const { fetch, calls } = fakeFetch(...responses);
  const rejected: (string | undefined)[] = [];
  const tokens = {
    getAccess: async (rejectedToken?: string) => {
      rejected.push(rejectedToken);
      return { realmId: "9341452", accessToken: rejectedToken ? "second" : "first" };
    },
  };
  return { client: new QuickBooksClient({ environment, tokens, fetch }), calls, rejected };
}

const unauthorized = () => new Response("", { status: 401 });

describe("QuickBooksClient", () => {
  it.each([
    ["sandbox", "https://sandbox-quickbooks.api.intuit.com"],
    ["production", "https://quickbooks.api.intuit.com"],
  ] as const)("uses the %s base URL", async (environment, base) => {
    const { client, calls } = setup(environment, Response.json({ ok: true }));

    await expect(client.request("invoice/1", schema)).resolves.toEqual({ ok: true });
    expect(calls[0].url).toBe(`${base}/v3/company/9341452/invoice/1`);
    expect(calls[0].method).toBe("GET");
    expect(calls[0].headers.get("Authorization")).toBe("Bearer first");
    expect(calls[0].headers.get("Accept")).toBe("application/json");
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
  });

  it("posts a JSON body", async () => {
    const { client, calls } = setup("sandbox", Response.json({ ok: true }));

    await client.request("invoice", schema, { Id: "1" });

    expect(calls[0]).toMatchObject({ method: "POST", body: { Id: "1" } });
    expect(calls[0].headers.get("Content-Type")).toBe("application/json");
  });

  it("forces one refresh after a 401 and repeats the request", async () => {
    const { client, calls, rejected } = setup("sandbox", unauthorized(), Response.json({ ok: true }));

    await expect(client.request("invoice/1", schema)).resolves.toEqual({ ok: true });
    expect(rejected).toEqual([undefined, "first"]);
    expect(calls[1].headers.get("Authorization")).toBe("Bearer second");
  });

  it("gives up on a second 401", async () => {
    const { client, calls } = setup("sandbox", unauthorized(), unauthorized());

    await expect(client.request("invoice/1", schema)).rejects.toMatchObject({ status: 401, code: "HTTP_401" });
    expect(calls).toHaveLength(2);
  });

  it("keeps the service's error code and drops its message", async () => {
    const fault = { Fault: { Error: [{ code: "5010", Message: "secret detail" }], type: "ValidationFault" } };
    const { client } = setup("sandbox", Response.json(fault, { status: 400 }));

    const error = await client.request("invoice", schema, {}).catch((reason: unknown) => reason);

    expect(error).toMatchObject({ service: "quickbooks", status: 400, code: "5010" });
    expect(String(error)).not.toContain("secret detail");
  });

  it.each([
    ["not JSON", new Response("<html>")],
    ["not the expected shape", Response.json({})],
  ])("throws when the answer is %s", async (_, response) => {
    const { client } = setup("sandbox", response);

    await expect(client.request("invoice/1", schema)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
