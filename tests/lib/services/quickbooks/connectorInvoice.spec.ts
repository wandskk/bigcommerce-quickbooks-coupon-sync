import { describe, expect, it } from "vitest";
import { assertSandbox, buildConnectorInvoice, orderLinesSchema, orderTotalsSchema } from "@/lib/services/quickbooks/connectorInvoice";

const build = (totals: object, lines: object[]) =>
  buildConnectorInvoice({
    documentNumber: "BC-101",
    customerId: "58",
    itemId: "1",
    totals: orderTotalsSchema.parse({ shipping_cost_ex_tax: "0.0000", ...totals }),
    lines: orderLinesSchema.parse(lines),
  });

const itemLine = (description: string, amount: number) => ({
  DetailType: "SalesItemLineDetail",
  Amount: amount,
  Description: description,
  SalesItemLineDetail: { ItemRef: { value: "1" } },
});

const mug = { name: "Mug", quantity: 3, total_ex_tax: "0.3000" };
const shirt = { name: "Shirt", quantity: 1, total_ex_tax: "19.9900" };

describe("buildConnectorInvoice", () => {
  it("puts every order line on the generic item and one discount line with the total", () => {
    const invoice = build({ coupon_discount: "0.1000", discount_amount: "0.2000" }, [mug, shirt]);

    expect(invoice).toEqual({
      DocNumber: "BC-101",
      CustomerRef: { value: "58" },
      Line: [
        itemLine("3 x Mug", 0.3),
        itemLine("1 x Shirt", 19.99),
        { DetailType: "DiscountLineDetail", Amount: 0.3, DiscountLineDetail: { PercentBased: false } },
      ],
    });
  });

  it("adds the shipping cost as its own line, so the invoice matches the order total", () => {
    const invoice = build(
      { coupon_discount: "0.0000", discount_amount: "0.0000", shipping_cost_ex_tax: "8.0000" },
      [shirt],
    );

    expect(invoice.Line).toEqual([itemLine("1 x Shirt", 19.99), itemLine("Shipping", 8)]);
  });

  it("has no discount line when nothing was discounted", () => {
    const invoice = build({ coupon_discount: "0.0000", discount_amount: "0.0000" }, [shirt]);

    expect(invoice.Line).toEqual([itemLine("1 x Shirt", 19.99)]);
  });

  it("carries no coupon code anywhere", () => {
    const invoice = build(
      { coupon_discount: "5", discount_amount: "0", coupon_code: "SAVE10" },
      [{ ...shirt, applied_discounts: [{ code: "SAVE10" }] }],
    );

    expect(JSON.stringify(invoice)).not.toContain("SAVE10");
  });

  it("rejects an amount that is not a number", () => {
    expect(() => build({ coupon_discount: "abc", discount_amount: "0" }, [shirt])).toThrow();
  });

  it("rejects an order without lines", () => {
    expect(() => build({ coupon_discount: "0", discount_amount: "0" }, [])).toThrow();
  });
});

describe("assertSandbox", () => {
  it("lets the sandbox through and refuses production", () => {
    expect(() => assertSandbox("sandbox")).not.toThrow();
    expect(() => assertSandbox("production")).toThrow("sandbox");
  });
});
