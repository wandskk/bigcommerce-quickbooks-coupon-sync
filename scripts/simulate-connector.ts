// Stands in for Intuit's BigCommerce connector in the demo: creates in the QuickBooks sandbox the invoice the
// connector would create, with the discount total and without the coupon code.
// Usage: npx tsx --env-file-if-exists=.env.local scripts/simulate-connector.ts <order id>
import { z } from "zod";
import { bigCommerceRequest } from "../src/infra/bigcommerce/bigcommerce-api";
import { PgDatabase } from "../src/infra/db/database";
import { QboConnectionStore } from "../src/infra/db/qbo-connection.store";
import { readEnv } from "../src/infra/env";
import { AccessTokenProvider } from "../src/infra/quickbooks/access-token.provider";
import {
  assertSandbox,
  buildConnectorInvoice,
  orderLinesSchema,
  orderTotalsSchema,
} from "../src/infra/quickbooks/connector-invoice";
import { QuickBooksOAuthClient } from "../src/infra/quickbooks/oauth-client";
import { QuickBooksClient } from "../src/infra/quickbooks/quickbooks-client";
import { documentNumber, QuickBooksSalesDocuments } from "../src/infra/quickbooks/quickbooks-sales-documents";

// The largest page the products endpoint returns; demo orders are far below it.
const MAX_LINES = 250;

const rows = z.array(z.object({ Id: z.string() })).min(1);
const customersSchema = z.object({ QueryResponse: z.object({ Customer: rows }) });
const itemsSchema = z.object({ QueryResponse: z.object({ Item: rows }) });
const createdSchema = z.object({ Invoice: z.object({ Id: z.string(), DocNumber: z.string() }) });

async function simulate(orderId: number, database: PgDatabase): Promise<void> {
  const environment = readEnv("QBO_ENVIRONMENT");
  assertSandbox(environment);

  const store = {
    storeHash: readEnv("BIGCOMMERCE_STORE_HASH"),
    accessToken: readEnv("BIGCOMMERCE_ACCESS_TOKEN"),
  };
  const clock = { now: () => new Date() };
  const oauth = new QuickBooksOAuthClient({
    clientId: readEnv("QBO_CLIENT_ID"),
    clientSecret: readEnv("QBO_CLIENT_SECRET"),
    redirectUri: readEnv("QBO_REDIRECT_URI"),
    clock,
  });
  const connection = new QboConnectionStore(database, readEnv("TOKEN_ENCRYPTION_KEY"));
  const quickBooks = new QuickBooksClient({
    environment,
    tokens: new AccessTokenProvider(connection, oauth, clock),
  });
  const prefix = readEnv("QBO_DOC_NUMBER_PREFIX");
  const number = documentNumber(prefix, orderId);

  // A second document with the same number would leave the order failed as MULTIPLE_DOCUMENTS.
  const existing = await new QuickBooksSalesDocuments(quickBooks, prefix).findByOrderId(orderId);
  if (existing.length > 0) throw new Error(`${number} already exists in QuickBooks`);

  const totals = await bigCommerceRequest(store, `v2/orders/${orderId}`, orderTotalsSchema);
  const lines = await bigCommerceRequest(store, `v2/orders/${orderId}/products?limit=${MAX_LINES}`, orderLinesSchema);
  if (lines.length === MAX_LINES) throw new Error(`Order ${orderId} has too many lines for the simulator`);

  const query = <T>(sql: string, schema: z.ZodType<T>) =>
    quickBooks.request(`query?query=${encodeURIComponent(sql)}`, schema);
  const customers = await query("select * from Customer maxresults 1", customersSchema);
  const items = await query("select * from Item where Type = 'Service' maxresults 1", itemsSchema);

  const { Invoice } = await quickBooks.request(
    "invoice",
    createdSchema,
    buildConnectorInvoice({
      documentNumber: number,
      customerId: customers.QueryResponse.Customer[0].Id,
      itemId: items.QueryResponse.Item[0].Id,
      totals,
      lines,
    }),
  );
  // QuickBooks numbers the invoice itself unless the company allows custom numbers.
  if (Invoice.DocNumber !== number) {
    throw new Error(
      `Invoice ${Invoice.Id} was numbered ${Invoice.DocNumber}: turn on "Custom transaction numbers" in QuickBooks`,
    );
  }
  console.log(`Created invoice ${Invoice.DocNumber} (id ${Invoice.Id})`);
}

async function main() {
  const orderId = Number(process.argv[2]);
  if (!Number.isInteger(orderId) || orderId <= 0) throw new Error("Usage: simulate-connector.ts <order id>");

  const database = PgDatabase.connect(readEnv("DATABASE_URL"));
  try {
    await simulate(orderId, database);
  } finally {
    await database.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
