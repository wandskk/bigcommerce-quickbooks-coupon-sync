import { describe, expect, it } from "vitest";
import { fetchWithTimeout } from "@/lib/utils/fetch.utils";

const failingWith = (error: unknown): typeof fetch => () => Promise.reject(error);

describe("fetchWithTimeout", () => {
  it("sends the request with a timeout signal", async () => {
    let sent: RequestInit | undefined;
    const send: typeof fetch = async (_, init) => {
      sent = init;
      return new Response("ok");
    };

    const response = await fetchWithTimeout("bigcommerce", "https://api.test", { method: "POST" }, send);

    expect(await response.text()).toBe("ok");
    expect(sent).toMatchObject({ method: "POST", signal: expect.any(AbortSignal) });
  });

  it.each([
    ["TimeoutError", new DOMException("timed out", "TimeoutError")],
    ["ECONNREFUSED", new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } })],
  ])("names the service that did not answer: %s", async (code, error) => {
    await expect(
      fetchWithTimeout("bigcommerce", "https://api.test", {}, failingWith(error)),
    ).rejects.toMatchObject({ service: "bigcommerce", code });
  });
});
