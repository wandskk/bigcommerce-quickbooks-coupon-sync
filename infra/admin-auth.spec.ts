import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAdmin, unauthorized } from "@/lib/helpers/admin.helpers";

beforeEach(() => vi.stubEnv("ADMIN_PASSWORD", "pa:ss word for tests"));
afterEach(() => vi.unstubAllEnvs());

const basic = (credentials: string) =>
  new Headers({ authorization: `Basic ${Buffer.from(credentials).toString("base64")}` });

describe("admin auth", () => {
  it.each(["admin:pa:ss word for tests", ":pa:ss word for tests"])("accepts the password with any user name: %s", (credentials) => {
    expect(isAdmin(basic(credentials))).toBe(true);
  });

  it.each([
    ["no header", new Headers()],
    ["a wrong password", basic("admin:guess")],
    ["no separator", basic("pa:ss word for tests")],
    ["another scheme", new Headers({ authorization: "Bearer pa:ss word for tests" })],
  ])("refuses %s", (_, headers) => {
    expect(isAdmin(headers)).toBe(false);
  });

  it("asks the browser for credentials", () => {
    const response = unauthorized();

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toMatch(/^Basic /);
  });
});
