import { z } from "zod";
import type { SalesDocument, SalesDocuments } from "../../application/ports";
import { DomainError } from "../../domain/domain-error";
import type { DocumentType } from "../../domain/order-sync.entity";
import type { QuickBooksClient } from "./quickbooks-client";
import { QuickBooksError } from "./quickbooks-error";

const TYPES: DocumentType[] = ["Invoice", "SalesReceipt"];
const CLOSED_PERIOD = "6210";
// Also answered with 400, but not a verdict on the document: a stale token (read it again) and a company whose
// subscription ended (affects every order until it is renewed).
const TEMPORARY_REFUSALS = ["5010", "6190"];

const rowSchema = z.object({
  Id: z.string(),
  SyncToken: z.string(),
  DocNumber: z.string(),
  PrivateNote: z.string().optional(),
});
const querySchema = z.object({
  QueryResponse: z.object({ Invoice: z.array(rowSchema).optional(), SalesReceipt: z.array(rowSchema).optional() }),
});

export function documentNumber(prefix: string, orderId: number): string {
  return `${prefix}${orderId}`;
}

export class QuickBooksSalesDocuments implements SalesDocuments {
  constructor(
    private readonly client: QuickBooksClient,
    private readonly prefix: string,
  ) {}

  async findByOrderId(orderId: number): Promise<SalesDocument[]> {
    const number = documentNumber(this.prefix, orderId).replace(/[\\']/g, "\\$&");
    const found: SalesDocument[] = [];
    for (const type of TYPES) {
      const sql = `select * from ${type} where DocNumber = '${number}'`;
      const { QueryResponse } = await this.client.request(`query?query=${encodeURIComponent(sql)}`, querySchema);
      for (const row of QueryResponse[type] ?? []) {
        const { Id: id, SyncToken: syncToken, DocNumber, PrivateNote } = row;
        found.push({ id, type, syncToken, number: DocNumber, note: PrivateNote ?? null });
      }
    }
    return found;
  }

  async updateNote({ id, type, syncToken }: SalesDocument, note: string): Promise<void> {
    try {
      await this.client.request(type.toLowerCase(), z.object({ [type]: z.object({ Id: z.string() }) }), {
        Id: id,
        SyncToken: syncToken,
        sparse: true,
        PrivateNote: note,
      });
    } catch (error) {
      if (!(error instanceof QuickBooksError)) throw error;
      if (error.code === CLOSED_PERIOD) throw new DomainError("ACCOUNTING_PERIOD_CLOSED");
      if (error.status === 400 && !TEMPORARY_REFUSALS.includes(error.code)) {
        throw new DomainError(`DOCUMENT_UPDATE_REJECTED:${error.code}`);
      }
      throw error;
    }
  }
}
