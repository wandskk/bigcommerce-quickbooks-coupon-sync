import type { DocumentType, OrderSync } from "@/lib/services/order/orderSync";

export interface OrderSyncRepository {
  findByOrderId(orderId: number): Promise<OrderSync | null>;
  // Triggers run concurrently: writes only if the stored version (0 when absent) still equals the one in `sync`,
  // then increments it. Otherwise throws DomainError("SAVE_CONFLICT") and writes nothing.
  save(sync: OrderSync): Promise<void>;
}

export interface StoreOrder {
  id: number;
  statusId: number;
  couponCodes: string[];
}

export interface StoreOrders {
  get(orderId: number): Promise<StoreOrder | null>;
}

export interface SalesDocument {
  id: string;
  type: DocumentType;
  syncToken: string;
  number: string;
  note: string | null;
}

export interface SalesDocuments {
  findByOrderId(orderId: number): Promise<SalesDocument[]>;
  // A stale syncToken must be thrown, never retried here: the note was computed from the version that was read,
  // so writing it again could erase an edit made by the merchant.
  updateNote(document: SalesDocument, note: string): Promise<void>;
}

export interface Clock {
  now(): Date;
}
