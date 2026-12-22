// The wiring of the app. Everything is built on first use: a build must not need the environment.
import { PgDatabase } from "@/db/database";
import { BigCommerceOrders } from "@/lib/services/bigcommerce/orders";
import { PostgresOrderSyncRepository } from "@/lib/services/order/orderSyncRepository";
import { ReconcileOrder } from "@/lib/services/order/reconcileOrder";
import { AccessTokenProvider } from "@/lib/services/quickbooks/accessToken";
import { QuickBooksClient } from "@/lib/services/quickbooks/client";
import { QboConnectionStore } from "@/lib/services/quickbooks/connectionStore";
import { QuickBooksOAuthClient } from "@/lib/services/quickbooks/oauthClient";
import { QuickBooksSalesDocuments } from "@/lib/services/quickbooks/salesDocuments";
import type { Clock } from "@/lib/types/order.types";
import { readEnv } from "@/lib/validators/env";

export const clock: Clock = { now: () => new Date() };

function once<T>(create: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= create());
}

const getDatabase = once(() => PgDatabase.connect(readEnv("DATABASE_URL")));

export const getOrderSyncs = once(() => new PostgresOrderSyncRepository(getDatabase()));

export const getQboConnections = once(() => new QboConnectionStore(getDatabase(), readEnv("TOKEN_ENCRYPTION_KEY")));

export const getQuickBooksOAuth = once(
  () =>
    new QuickBooksOAuthClient({
      clientId: readEnv("QBO_CLIENT_ID"),
      clientSecret: readEnv("QBO_CLIENT_SECRET"),
      redirectUri: readEnv("QBO_REDIRECT_URI"),
      clock,
    }),
);

export const getQboTokens = once(() => new AccessTokenProvider(getQboConnections(), getQuickBooksOAuth(), clock));

export const getReconcileOrder = once(() => {
  const storeOrders = new BigCommerceOrders({
    storeHash: readEnv("BIGCOMMERCE_STORE_HASH"),
    accessToken: readEnv("BIGCOMMERCE_ACCESS_TOKEN"),
  });
  const quickBooks = new QuickBooksClient({
    environment: readEnv("QBO_ENVIRONMENT"),
    tokens: getQboTokens(),
  });
  const salesDocuments = new QuickBooksSalesDocuments(quickBooks, readEnv("QBO_DOC_NUMBER_PREFIX"));
  return new ReconcileOrder(getOrderSyncs(), storeOrders, salesDocuments, clock);
});
