import { describe, expect, it } from "vitest";
import { CouponMarker } from "@/lib/services/order/couponMarker";
import { DomainError } from "@/lib/services/order/domainError";

const errorWith = (code: string) => expect.objectContaining({ code });
const marker = CouponMarker.create(["SAVE10", "FREESHIP"]);

describe("CouponMarker.create", () => {
  it("formats the marker keeping the order of the codes", () => {
    expect(marker.text).toBe("[BC-COUPON: SAVE10, FREESHIP]");
  });

  it("trims codes, drops blanks and drops repeats ignoring case", () => {
    const result = CouponMarker.create([" Save10 ", "", "  ", "SAVE10", "other\n"]);

    expect(result.text).toBe("[BC-COUPON: Save10, other]");
  });

  it.each([[[]], [["", "   "]]])("requires at least one code: %j", (codes) => {
    expect(() => CouponMarker.create(codes)).toThrow(errorWith("COUPON_CODES_REQUIRED"));
  });

  it.each(["A[B", "A]B", "A,B", "A\nB", "A\rB"])("rejects a code that would break the marker: %j", (code) => {
    expect(() => CouponMarker.create([code])).toThrow(errorWith("COUPON_CODE_INVALID"));
  });

  it("throws a domain error", () => {
    expect(() => CouponMarker.create([])).toThrow(DomainError);
  });
});

describe("CouponMarker.equals", () => {
  it("compares by value", () => {
    expect(marker.equals(CouponMarker.create(["SAVE10", "FREESHIP"]))).toBe(true);
    expect(marker.equals(CouponMarker.create(["SAVE10"]))).toBe(false);
  });
});

describe("CouponMarker.isIn", () => {
  it("finds the exact marker inside a note", () => {
    expect(marker.isIn(`Call first\n${marker.text}\nThanks`)).toBe(true);
  });

  it.each([null, undefined, "", "SAVE10, FREESHIP", "[BC-COUPON: SAVE10]", "[BC-COUPON: FREESHIP, SAVE10]"])(
    "is false for %j",
    (note) => {
      expect(marker.isIn(note)).toBe(false);
    },
  );
});

describe("CouponMarker.appendTo", () => {
  it.each([null, undefined, ""])("returns only the marker for an empty note: %j", (note) => {
    expect(marker.appendTo(note)).toBe(marker.text);
  });

  it("adds the marker on a new line after the existing text", () => {
    expect(marker.appendTo("Call first")).toBe(`Call first\n${marker.text}`);
  });

  it("leaves a note that already has the marker unchanged", () => {
    const note = `Call first\n${marker.text}\nThanks`;

    expect(marker.appendTo(note)).toBe(note);
  });

  it("replaces a different marker and keeps the rest", () => {
    const note = "Call first [BC-COUPON: OLD] today\nThanks";

    expect(marker.appendTo(note)).toBe(`Call first ${marker.text} today\nThanks`);
  });

  it("writes codes with replacement patterns literally", () => {
    const special = CouponMarker.create(["$&OFF"]);

    expect(special.appendTo("[BC-COUPON: OLD]")).toBe("[BC-COUPON: $&OFF]");
  });

  it("keeps the merchant's text when an old marker lost its closing bracket", () => {
    const note = "[BC-COUPON: OLD call client [urgent] today";

    expect(marker.appendTo(note)).toBe(`${note}\n${marker.text}`);
  });

  it("accepts a result of exactly 4000 characters", () => {
    const note = "x".repeat(4000 - marker.text.length - 1);

    expect(marker.appendTo(note)).toHaveLength(4000);
  });

  it("refuses to go over 4000 characters instead of cutting the note", () => {
    const note = "x".repeat(4000 - marker.text.length);

    expect(() => marker.appendTo(note)).toThrow(errorWith("NOTE_TOO_LONG"));
  });
});
