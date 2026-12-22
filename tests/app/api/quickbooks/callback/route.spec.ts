import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDatabase, type TestDatabase } from "@/tests/helpers/testDatabase";
import { QboConnectionStore } from "@/lib/services/quickbooks/connectionStore";
import { signState, STATE_COOKIE } from "@/lib/services/quickbooks/oauthState";
import { QuickBooksError } from "@/lib/services/quickbooks/quickbooksError";
import { GET } from "@/app/api/quickbooks/callback/route";

const app = vi.hoisted(() => ({
  connections: null as unknown,
  exchangeCode: null as unknown,
}));

vi.mock("@/lib/services/container", () => ({
  getQboConnections: () => app.connections,
  getQuickBooksOAuth: () => ({ exchangeCode: app.exchangeCode }),
}));

const key = Buffer.alloc(32, 1);
const tokens = { accessToken: "access", refreshToken: "refresh", accessExpiresAt: new Date("2026-01-10T13:00:00Z") };

let database: TestDatabase;
let store: QboConnectionStore;
beforeAll(async () => {
  database = await createTestDatabase();
  store = new QboConnectionStore(database, key);
});
afterAll(() => database.close());

beforeEach(async () => {
  await database.query("DELETE FROM qbo_connection");
  app.connections = store;
  app.exchangeCode = async () => tokens;
  vi.stubEnv("ADMIN_PASSWORD", "long-test-password");
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", key.toString("base64"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const admin = `Basic ${Buffer.from("admin:long-test-password").toString("base64")}`;
const callback = ({
  query = "code=abc&realmId=123&state=nonce",
  cookie = signState("nonce", key),
  authorization = admin,
} = {}) =>
  GET(
    new NextRequest(`https://app.test/api/quickbooks/callback?${query}`, {
      headers: { authorization, cookie: `${STATE_COOKIE}=${cookie}` },
    }),
  );

describe("QuickBooks callback", () => {
  it("stores the company and its tokens and goes to the admin page", async () => {
    const response = await callback();

    expect(response.headers.get("location")).toBe("https://app.test/admin");
    expect(response.headers.get("set-cookie")).toContain(`${STATE_COOKIE}=; Path=/api/quickbooks;`);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    await expect(store.read()).resolves.toEqual({ realmId: "123", ...tokens });
  });

  it("is for the admin only", async () => {
    const response = await callback({ authorization: "" });

    expect(response.status).toBe(401);
    await expect(store.read()).resolves.toBeNull();
  });

  it.each([
    ["a state that was not issued here", { cookie: signState("nonce", Buffer.alloc(32, 2)) }],
    ["a state other than the signed one", { query: "code=abc&realmId=123&state=other" }],
    ["a missing state", { query: "code=abc&realmId=123" }],
    ["a refused authorization", { query: "error=access_denied&state=nonce" }],
    ["a company id that is not a number", { query: "code=abc&realmId=1%2F..&state=nonce" }],
  ])("rejects %s", async (_, request) => {
    const response = await callback(request);

    expect(response.status).toBe(400);
    await expect(store.read()).resolves.toBeNull();
  });

  it("reports a failed code exchange without storing anything", async () => {
    app.exchangeCode = () => Promise.reject(new QuickBooksError("invalid_grant", 400));

    const response = await callback();

    expect(response.status).toBe(502);
    expect(console.error).toHaveBeenCalledWith(
      JSON.stringify({ event: "qbo_connect_failed", code: "invalid_grant", service: "quickbooks", status: 400 }),
    );
    await expect(store.read()).resolves.toBeNull();
  });
});
