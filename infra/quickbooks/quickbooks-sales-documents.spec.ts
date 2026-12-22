import { describe, expect, it } from "vitest";
import type { SalesDocument } from "@/lib/types/order.types";
import { DomainError } from "@/lib/services/order/domainError";
import { fakeFetch } from "@/infra/bigcommerce/fake-fetch.spec-helper";
import { QuickBooksClient } from "@/lib/services/quickbooks/client";
import { QuickBooksSalesDocuments } from "@/lib/services/quickbooks/salesDocuments";

function setup(prefix: string, ...responses: Response[]) {
  const { fetch, calls } = fakeFetch(...responses);
  const tokens = { getAccess: async () => ({ realmId: "9341452", accessToken: "test-token" }) };
  const client = new QuickBooksClient({ environment: "sandbox", tokens, fetch });
  return { documents: new QuickBooksSalesDocuments(client, prefix), calls };
}

const found = (entity: string, ...rows: object[]) => Response.json({ QueryResponse: { [entity]: rows } });
const nothing = () => Response.json({ QueryResponse: {} });
const queryOf = (url: string) => new URL(url).searchParams.get("query");

const receipt: SalesDocument = { id: "146", type: "SalesReceipt", syncToken: "3", number: "BC-101", note: null };

describe("QuickBooksSalesDocuments", () => {
  it("finds invoices and sales receipts by document number", async () => {
    const { documents, calls } = setup(
      "BC-",
      found("Invoice", { Id: "145", SyncToken: "0", DocNumber: "BC-101", PrivateNote: "Call first" }),
      found("SalesReceipt", { Id: "146", SyncToken: "3", DocNumber: "BC-101" }),
    );

    await expect(documents.findByOrderId(101)).resolves.toEqual([
      { id: "145", type: "Invoice", syncToken: "0", number: "BC-101", note: "Call first" },
      receipt,
    ]);
    expect(calls.map((call) => queryOf(call.url))).toEqual([
      "select * from Invoice where DocNumber = 'BC-101'",
      "select * from SalesReceipt where DocNumber = 'BC-101'",
    ]);
  });

  it("returns an empty list when nothing matches", async () => {
    const { documents } = setup("BC-", nothing(), nothing());

    await expect(documents.findByOrderId(101)).resolves.toEqual([]);
  });

  it("escapes quotes and backslashes in the document number", async () => {
    const { documents, calls } = setup("O'B\\-", nothing(), nothing());

    await documents.findByOrderId(101);

    expect(queryOf(calls[0].url)).toBe("select * from Invoice where DocNumber = 'O\\'B\\\\-101'");
  });

  it("sends a sparse update with only the private note", async () => {
    const { documents, calls } = setup("BC-", Response.json({ SalesReceipt: { Id: "146" } }));

    await documents.updateNote(receipt, "[BC-COUPON: SAVE10]");

    expect(calls[0].url).toBe("https://sandbox-quickbooks.api.intuit.com/v3/company/9341452/salesreceipt");
    expect(calls[0].body).toEqual({ Id: "146", SyncToken: "3", sparse: true, PrivateNote: "[BC-COUPON: SAVE10]" });
  });

  const fault = (code: string, status = 400) => Response.json({ Fault: { Error: [{ code }] } }, { status });

  it("throws a stale object error without retrying", async () => {
    const { documents, calls } = setup("BC-", fault("5010"));

    await expect(documents.updateNote(receipt, "note")).rejects.toMatchObject({ code: "5010" });
    expect(calls).toHaveLength(1);
  });

  it("leaves a company-wide refusal to be tried again: it is not about this document", async () => {
    const { documents } = setup("BC-", fault("6190"));

    await expect(documents.updateNote(receipt, "note")).rejects.not.toBeInstanceOf(DomainError);
  });

  it("turns any other refused update into a domain error that keeps the code", async () => {
    const { documents } = setup("BC-", fault("6000"));

    const error = await documents.updateNote(receipt, "note").catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({ code: "DOCUMENT_UPDATE_REJECTED:6000" });
  });

  it.each([429, 500])("leaves status %i to be tried again", async (status) => {
    const { documents } = setup("BC-", new Response("", { status }));

    await expect(documents.updateNote(receipt, "note")).rejects.toMatchObject({ status, code: `HTTP_${status}` });
  });

  it.each([400, 500])("turns a closed period into a domain error, also with status %i", async (status) => {
    const { documents } = setup("BC-", fault("6210", status));

    const error = await documents.updateNote(receipt, "note").catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({ code: "ACCOUNTING_PERIOD_CLOSED" });
  });
});
