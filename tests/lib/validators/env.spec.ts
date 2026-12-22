import { afterEach, describe, expect, it, vi } from "vitest";
import { readEnv } from "@/lib/validators/env";

afterEach(() => vi.unstubAllEnvs());

describe("readEnv", () => {
  it("returns the value of the requested variable only, without requiring the others", () => {
    vi.stubEnv("DATABASE_URL", "postgres://localhost/app");
    vi.stubEnv("CRON_SECRET", "");

    expect(readEnv("DATABASE_URL")).toBe("postgres://localhost/app");
  });

  it("names the missing variable, treating an empty one as missing", () => {
    vi.stubEnv("CRON_SECRET", "");

    expect(() => readEnv("CRON_SECRET")).toThrow("CRON_SECRET");
    expect(() => readEnv("CRON_SECRET")).toThrow(expect.objectContaining({ code: "INVALID_ENV_CRON_SECRET" }));
  });

  it.each(["ADMIN_PASSWORD", "CRON_SECRET", "BIGCOMMERCE_WEBHOOK_SECRET"] as const)("refuses a short %s", (name) => {
    vi.stubEnv(name, "x".repeat(15));
    expect(() => readEnv(name)).toThrow(name);

    vi.stubEnv(name, "x".repeat(16));
    expect(readEnv(name)).toHaveLength(16);
  });

  it("defaults the document number prefix only when it is not set", () => {
    vi.stubEnv("QBO_DOC_NUMBER_PREFIX", undefined);
    expect(readEnv("QBO_DOC_NUMBER_PREFIX")).toBe("BC-");

    vi.stubEnv("QBO_DOC_NUMBER_PREFIX", "");
    expect(readEnv("QBO_DOC_NUMBER_PREFIX")).toBe("");
  });

  it("accepts only the two QuickBooks environments", () => {
    vi.stubEnv("QBO_ENVIRONMENT", "staging");

    expect(() => readEnv("QBO_ENVIRONMENT")).toThrow("QBO_ENVIRONMENT");
  });

  it("decodes a 32 byte encryption key", () => {
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));

    expect(readEnv("TOKEN_ENCRYPTION_KEY")).toEqual(Buffer.alloc(32, 7));
  });

  it("rejects a key of the wrong size without echoing it", () => {
    const short = Buffer.alloc(16, 7).toString("base64");
    vi.stubEnv("TOKEN_ENCRYPTION_KEY", short);

    expect(() => readEnv("TOKEN_ENCRYPTION_KEY")).toThrow(/^Missing or invalid env variable: TOKEN_ENCRYPTION_KEY$/);
  });
});
