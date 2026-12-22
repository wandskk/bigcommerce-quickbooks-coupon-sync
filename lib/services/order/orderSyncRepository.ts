import type { Database, Row } from "@/db/database";
import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { OrderSyncRepository } from "@/lib/types/order.types";
import type { DocumentType, OrderSyncStatus } from "@/lib/types/order.types";
import { DomainError } from "./domainError";
import { OrderSync } from "./orderSync";

const DEFAULT_PENDING_LIMIT = 100;

type OrderSyncRow = {
  order_id: number;
  status: OrderSyncStatus;
  coupon_codes: string[];
  document_id: string | null;
  document_type: DocumentType | null;
  attempts: number;
  failure_reason: string | null;
  received_at: Date;
  waiting_since: Date | null;
  held_since: Date | null;
  updated_at: Date;
  version: number;
};

// Every write takes the same parameters; $12 is the version that was read.
const INSERT = `
  INSERT INTO order_syncs (order_id, status, coupon_codes, document_id, document_type, attempts, failure_reason,
    received_at, waiting_since, held_since, updated_at, version)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::integer + 1)
  ON CONFLICT (order_id)`;

const INSERT_NEW = `${INSERT} DO NOTHING RETURNING *`;

const INSERT_OR_RELEASE_HOLD = `${INSERT} DO UPDATE
  SET held_since = NULL, updated_at = EXCLUDED.updated_at, version = order_syncs.version + 1
  WHERE order_syncs.held_since IS NOT NULL
  RETURNING *`;

const UPDATE = `
  UPDATE order_syncs SET status = $2, coupon_codes = $3, document_id = $4, document_type = $5, attempts = $6,
    failure_reason = $7, received_at = $8, waiting_since = $9, held_since = $10, updated_at = $11,
    version = version + 1
  WHERE order_id = $1 AND version = $12
  RETURNING *`;

// One statement, so the state and its history cannot diverge.
const withEvent = (write: string) => `
  WITH saved AS (${write})
  INSERT INTO sync_events (order_id, at, status, attempts, failure_reason)
  SELECT order_id, updated_at, status, attempts, failure_reason FROM saved
  RETURNING order_id`;

function toEntity(row: OrderSyncRow): OrderSync {
  return OrderSync.restore({
    orderId: row.order_id,
    status: row.status,
    couponCodes: row.coupon_codes,
    documentId: row.document_id,
    documentType: row.document_type,
    attempts: row.attempts,
    failureReason: row.failure_reason,
    receivedAt: row.received_at,
    waitingSince: row.waiting_since,
    heldSince: row.held_since,
    updatedAt: row.updated_at,
    version: row.version,
  });
}

export class PostgresOrderSyncRepository implements OrderSyncRepository {
  constructor(private readonly database: Database) {}

  async findByOrderId(orderId: number): Promise<OrderSync | null> {
    const [sync] = await this.select("WHERE order_id = $1", [orderId]);
    return sync ?? null;
  }

  async save(sync: OrderSync): Promise<void> {
    const written = await this.write(sync.toProps().version === 0 ? INSERT_NEW : UPDATE, sync);
    if (written.length === 0) throw new DomainError("SAVE_CONFLICT");
  }

  // Records a new order. An event also releases a held order: its status in the store may be another one now,
  // and the sweep must find it even if the run started by this event is lost.
  async recordEvent(orderId: number, now: Date): Promise<void> {
    await this.write(INSERT_OR_RELEASE_HOLD, OrderSync.receive({ orderId, now }));
  }

  // Failed and expired orders wait for a person, so they come before any newer update.
  listRecent(limit: number): Promise<OrderSync[]> {
    return this.select("ORDER BY status IN ('failed', 'expired') DESC, updated_at DESC LIMIT $1", [limit]);
  }

  // An order held for the whole wait limit, such as an abandoned checkout, is left out until its next event.
  listPending(now: Date, limit = DEFAULT_PENDING_LIMIT): Promise<OrderSync[]> {
    return this.select(
      `WHERE status = 'waiting_document'
          OR (status = 'received' AND (held_since IS NULL OR held_since > $1::timestamptz - make_interval(hours => $3)))
       ORDER BY updated_at LIMIT $2`,
      [now, limit, ORDER_CONSTANTS.waitLimitHours],
    );
  }

  private write(statement: string, sync: OrderSync): Promise<Row[]> {
    const props = sync.toProps();
    return this.database.query(withEvent(statement), [
      props.orderId,
      props.status,
      props.couponCodes,
      props.documentId,
      props.documentType,
      props.attempts,
      props.failureReason,
      props.receivedAt,
      props.waitingSince,
      props.heldSince,
      props.updatedAt,
      props.version,
    ]);
  }

  private async select(clauses: string, params: unknown[]): Promise<OrderSync[]> {
    const rows = await this.database.query<OrderSyncRow>(`SELECT * FROM order_syncs ${clauses}`, params);
    return rows.map(toEntity);
  }
}
