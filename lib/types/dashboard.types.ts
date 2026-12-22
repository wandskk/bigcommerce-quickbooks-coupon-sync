import type { OrderSyncStatus } from "@/lib/types/order.types";

export interface DashboardRow {
  orderId: number;
  status: OrderSyncStatus;
  statusLabel: string;
  couponCodes: string;
  attempts: number;
  document: string | null;
  updatedAt: string;
  updatedAtIso: string;
  reason: string | null;
  canRetry: boolean;
}

export interface DashboardTotal {
  status: OrderSyncStatus;
  label: string;
  count: number;
}

export interface Dashboard {
  rows: DashboardRow[];
  totals: DashboardTotal[];
}

export type RetryAction = (data: FormData) => Promise<void>;
