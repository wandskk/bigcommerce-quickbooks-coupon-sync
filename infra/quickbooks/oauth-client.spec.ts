import { describe, expect, it } from "vitest";
import { fakeFetch } from "@/infra/bigcommerce/fake-fetch.spec-helper";
import { QuickBooksOAuthClient } from "@/lib/services/quickbooks/oauthClient";

const NOW = new Date("2026-01-10T12:00:00.000Z");
const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
const granted = () =>
  Response.json({ token_type: "bearer", access_token: "new-access", refresh_token: "new-refresh", expires_in: 3600 });
const tokens = {
  accessToken: "new-access",
  refreshToken: "new-refresh",
  accessExpiresAt: new Date("2026-01-10T13:00:00.000Z"),
};

function setup(...responses: Response[]) {
  const { fetch, calls } = fakeFetch(...responses);
  // The shared fake records JSON bodies only, and this endpoint takes a form.
  const bodies: RequestInit["body"][] = [];
  const client = new QuickBooksOAuthClient({
    clientId: "client-id",
    clientSecret: "client-secret",
    redirectUri: "https://app.test/api/quickbooks/callback",
    clock: { now: () => NOW },
    fetch: (input, init) => {
      bodies.push(init?.body);
      return fetch(input, init);
    },
  });
  return { client, calls, bodies };
}

const form = (body: RequestInit["body"]) => Object.fromEntries(body as URLSearchParams);

describe("QuickBooksOAuthClient", () => {
  it("builds the authorize URL with the accounting scope", () => {
    const url = new URL(setup().client.authorizeUrl("state-1"));

    expect(url.origin + url.pathname).toBe("https://appcenter.intuit.com/connect/oauth2");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-id",
      redirect_uri: "https://app.test/api/quickbooks/callback",
      response_type: "code",
      scope: "com.intuit.quickbooks.accounting",
      state: "state-1",
    });
  });

  it("exchanges an authorization code", async () => {
    const { client, calls, bodies } = setup(granted());

    await expect(client.exchangeCode("code-1")).resolves.toEqual(tokens);

    const [{ url, method, headers, signal }] = calls;
    expect(url).toBe(TOKEN_URL);
    expect(method).toBe("POST");
    expect(headers.get("Authorization")).toBe(`Basic ${Buffer.from("client-id:client-secret").toString("base64")}`);
    expect(headers.get("Accept")).toBe("application/json");
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(form(bodies[0])).toEqual({
      grant_type: "authorization_code",
      code: "code-1",
      redirect_uri: "https://app.test/api/quickbooks/callback",
    });
  });

  it("refreshes the tokens", async () => {
    const { client, bodies } = setup(granted());

    await expect(client.refresh("old-refresh")).resolves.toEqual(tokens);
    expect(form(bodies[0])).toEqual({ grant_type: "refresh_token", refresh_token: "old-refresh" });
  });

  it("keeps service, status and error code, and no token", async () => {
    const { client } = setup(
      Response.json({ error: "invalid_grant", error_description: "secret detail" }, { status: 400 }),
    );

    const error = await client.refresh("old-refresh").catch((reason: unknown) => reason);

    expect(error).toMatchObject({ service: "quickbooks", status: 400, code: "invalid_grant" });
    expect(String(error)).not.toMatch(/secret detail|old-refresh|client-secret/);
  });

  it.each([
    ["an error without a code", new Response("<html>", { status: 502 }), "HTTP_502"],
    ["an unexpected answer", Response.json({ access_token: "a" }), "INVALID_RESPONSE"],
  ])("handles %s", async (_, response, code) => {
    await expect(setup(response).client.refresh("old-refresh")).rejects.toMatchObject({ code });
  });
});
