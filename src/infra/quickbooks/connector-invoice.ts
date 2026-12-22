import { z } from "zod";

// BigCommerce sends money as decimal strings; integer cents keep the sums exact.
const cents = z.coerce.number().transform((value) => Math.round(value * 100));

export const orderTotalsSchema = z.object({ coupon_discount: cents, discount_amount: cents });
export const orderLinesSchema = z
  .array(z.object({ name: z.string(), quantity: z.number().int(), total_ex_tax: cents }))
  .min(1);

export function assertSandbox(environment: "sandbox" | "production"): void {
  if (environment !== "sandbox") throw new Error("This script only runs with QBO_ENVIRONMENT=sandbox");
}

interface ConnectorInvoiceInput {
  documentNumber: string;
  customerId: string;
  itemId: string;
  totals: z.infer<typeof orderTotalsSchema>;
  lines: z.infer<typeof orderLinesSchema>;
}

export function buildConnectorInvoice({ documentNumber, customerId, itemId, totals, lines }: ConnectorInvoiceInput) {
  const items = lines.map(({ name, quantity, total_ex_tax }) => ({
    DetailType: "SalesItemLineDetail",
    Amount: total_ex_tax / 100,
    Description: `${quantity} x ${name}`,
    SalesItemLineDetail: { ItemRef: { value: itemId } },
  }));
  const discount = totals.coupon_discount + totals.discount_amount;
  return {
    DocNumber: documentNumber,
    CustomerRef: { value: customerId },
    Line: [
      ...items,
      ...(discount > 0
        ? [{ DetailType: "DiscountLineDetail", Amount: discount / 100, DiscountLineDetail: { PercentBased: false } }]
        : []),
    ],
  };
}
