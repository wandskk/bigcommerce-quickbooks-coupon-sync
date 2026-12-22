import { DomainError } from "./domain-error";

const NOTE_LIMIT = 4000;
const EXISTING_MARKER = /\[BC-COUPON: [^[\]\r\n]*\]/;
const BREAKS_MARKER = /[[\],\r\n]/;

export class CouponMarker {
  private constructor(readonly text: string) {}

  static create(codes: string[]): CouponMarker {
    const unique = new Map<string, string>();
    for (const code of codes.map((raw) => raw.trim()).filter(Boolean)) {
      if (BREAKS_MARKER.test(code)) throw new DomainError("COUPON_CODE_INVALID");
      const key = code.toLowerCase();
      if (!unique.has(key)) unique.set(key, code);
    }
    if (unique.size === 0) throw new DomainError("COUPON_CODES_REQUIRED");
    return new CouponMarker(`[BC-COUPON: ${[...unique.values()].join(", ")}]`);
  }

  equals(other: CouponMarker): boolean {
    return this.text === other.text;
  }

  isIn(note: string | null | undefined): boolean {
    return note?.includes(this.text) ?? false;
  }

  appendTo(note: string | null | undefined): string {
    const current = note ?? "";
    if (this.isIn(current)) return current;

    // A replacer function keeps "$" in coupon codes from being read as a replacement pattern.
    const result = EXISTING_MARKER.test(current)
      ? current.replace(EXISTING_MARKER, () => this.text)
      : [current, this.text].filter(Boolean).join("\n");

    // The note belongs to the merchant, so it is never truncated to make room.
    if (result.length > NOTE_LIMIT) throw new DomainError("NOTE_TOO_LONG");
    return result;
  }
}
