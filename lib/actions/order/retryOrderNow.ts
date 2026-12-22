"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { isAdmin } from "@/lib/helpers/admin.helpers";
import { clock, getOrderSyncs, getReconcileOrder } from "@/lib/services/container";
import { retryOrder } from "@/lib/services/order/retryOrder";

export async function retryOrderNow(data: FormData): Promise<void> {
  if (!isAdmin(await headers())) throw new Error("UNAUTHORIZED");

  const orderId = Number(data.get("orderId"));
  if (!Number.isInteger(orderId) || orderId <= 0) return;

  await retryOrder({ orderSyncs: getOrderSyncs(), reconcileOrder: getReconcileOrder(), clock }, orderId);
  refresh();
}
