import type { OrderSyncStatus } from "@/lib/services/order/orderSync";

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
  canTry: boolean;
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
