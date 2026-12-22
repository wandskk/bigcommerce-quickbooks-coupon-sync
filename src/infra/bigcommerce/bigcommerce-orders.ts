import { z } from "zod";
import type { StoreOrder, StoreOrders } from "../../application/ports";
import { BigCommerceError, bigCommerceRequest, type BigCommerceConfig } from "./bigcommerce-api";

const COUPONS_PER_PAGE = 50;

const orderSchema = z.object({ id: z.number().int(), status_id: z.number().int() });
const couponsSchema = z.array(z.object({ code: z.string().nullish() })).nullable();

export class BigCommerceOrders implements StoreOrders {
  constructor(private readonly config: BigCommerceConfig) {}

  async get(orderId: number): Promise<StoreOrder | null> {
    let order: z.infer<typeof orderSchema>;
    try {
      order = await bigCommerceRequest(this.config, `v2/orders/${orderId}`, orderSchema);
    } catch (error) {
      if (error instanceof BigCommerceError && error.status === 404) return null;
      throw error;
    }
    return { id: order.id, statusId: order.status_id, couponCodes: await this.couponCodes(orderId) };
  }

  private async couponCodes(orderId: number): Promise<string[]> {
    const codes: string[] = [];
    for (let page = 1; ; page++) {
      const path = `v2/orders/${orderId}/coupons?page=${page}&limit=${COUPONS_PER_PAGE}`;
      const coupons = (await bigCommerceRequest(this.config, path, couponsSchema)) ?? [];
      for (const { code } of coupons) {
        if (code?.trim()) codes.push(code);
      }
      if (coupons.length < COUPONS_PER_PAGE) return codes;
    }
  }
}
