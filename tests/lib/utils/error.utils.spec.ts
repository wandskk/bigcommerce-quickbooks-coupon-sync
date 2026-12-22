import { describe, expect, it } from "vitest";
import { errorDetails } from "@/lib/utils/error.utils";

describe("errorDetails", () => {
  it("returns code, service and status, never the message", () => {
    const error = Object.assign(new Error("secret detail"), { code: "HTTP_500", service: "quickbooks", status: 500 });

    expect(errorDetails(error)).toEqual({ code: "HTTP_500", service: "quickbooks", status: 500 });
  });

  it.each([
    ["the code of the cause", new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }), "ECONNREFUSED"],
    ["the name of a timeout", new DOMException("timed out", "TimeoutError"), "TimeoutError"],
    ["the name of a programming error", new TypeError("secret detail"), "TypeError"],
    ["UNEXPECTED for a plain error", new Error("secret detail"), "UNEXPECTED"],
    ["UNEXPECTED for something that is not an error", null, "UNEXPECTED"],
  ])("falls back to %s", (_, error, code) => {
    expect(errorDetails(error)).toEqual({ code });
  });
});
