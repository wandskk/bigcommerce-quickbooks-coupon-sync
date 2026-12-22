import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

beforeEach(() => vi.stubEnv("ADMIN_PASSWORD", "long-test-password"));
afterEach(() => vi.unstubAllEnvs());

const request = (password?: string) =>
  new NextRequest("http://localhost/admin", {
    headers: password ? { authorization: `Basic ${Buffer.from(`admin:${password}`).toString("base64")}` } : {},
  });

describe("proxy", () => {
  it.each([undefined, "guess"])("challenges the browser when the password is %s", (password) => {
    expect(proxy(request(password))?.status).toBe(401);
  });

  it("lets the admin through", () => {
    expect(proxy(request("long-test-password"))).toBeUndefined();
  });
});
