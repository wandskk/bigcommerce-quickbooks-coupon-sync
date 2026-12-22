import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { matchesState, STATE_COOKIE } from "@/lib/services/quickbooks/oauthState";
import { GET } from "@/app/api/quickbooks/connect/route";

vi.mock("@/lib/services/container", () => ({
  getQuickBooksOAuth: () => ({ authorizeUrl: (state: string) => `https://intuit.test/authorize?state=${state}` }),
}));

const key = Buffer.alloc(32, 1);

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD", "long-test-password");
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", key.toString("base64"));
});
afterEach(() => vi.unstubAllEnvs());

const connect = (headers: Record<string, string> = {}) =>
  GET(new NextRequest("https://app.test/api/quickbooks/connect", { headers }));
const admin = { authorization: `Basic ${Buffer.from("admin:long-test-password").toString("base64")}` };

describe("QuickBooks connect", () => {
  it("is for the admin only", async () => {
    const response = await connect();

    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("sends the admin to Intuit with a state the callback can check", async () => {
    const response = await connect(admin);

    const state = new URL(response.headers.get("location") ?? "").searchParams.get("state");
    expect(response.status).toBe(307);
    const [value, ...attributes] = (response.headers.get("set-cookie") ?? "").split("; ");
    expect(matchesState(decodeURIComponent(value.replace(`${STATE_COOKIE}=`, "")), state, key)).toBe(true);
    expect(attributes).toEqual(expect.arrayContaining(["HttpOnly", "Secure", "SameSite=lax"]));
  });
});
