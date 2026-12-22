import { describe, expect, it } from "vitest";
import { decrypt, encrypt, safeEqual } from "@/lib/utils/crypto.utils";

const key = Buffer.alloc(32, 1);

describe("encrypt and decrypt", () => {
  it("round trips without leaving the plain text visible", () => {
    const sealed = encrypt("refresh-token-value", key);

    expect(sealed).not.toContain("refresh-token-value");
    expect(decrypt(sealed, key)).toBe("refresh-token-value");
  });

  it("uses a new random IV each time", () => {
    expect(encrypt("same", key)).not.toBe(encrypt("same", key));
  });

  it.each([0, 1, 2])("fails when part %i was tampered with", (index) => {
    const parts = encrypt("refresh-token-value", key).split(".");
    const bytes = Buffer.from(parts[index], "base64");
    bytes[0] ^= 1;
    parts[index] = bytes.toString("base64");

    expect(() => decrypt(parts.join("."), key)).toThrow();
  });

  it("rejects a truncated authentication tag", () => {
    const [iv, tag, data] = encrypt("refresh-token-value", key).split(".");
    const shortTag = Buffer.from(tag, "base64").subarray(0, 4).toString("base64");

    expect(() => decrypt([iv, shortTag, data].join("."), key)).toThrow();
  });

  it("fails with another key", () => {
    expect(() => decrypt(encrypt("value", key), Buffer.alloc(32, 2))).toThrow();
  });
});

describe("safeEqual", () => {
  it.each([
    ["secret", true],
    ["secreT", false],
    ["secret-and-more", false],
    ["", false],
  ])("compares %j", (given, expected) => {
    expect(safeEqual(given, "secret")).toBe(expected);
  });
});
