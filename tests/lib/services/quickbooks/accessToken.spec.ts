import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DomainError } from "@/lib/services/order/domainError";
import { QboConnectionStore, type QboTokens } from "@/lib/services/quickbooks/connectionStore";
import { createTestDatabase, type TestDatabase } from "@/tests/helpers/testDatabase";
import { AccessTokenProvider } from "@/lib/services/quickbooks/accessToken";
import { QuickBooksError } from "@/lib/services/quickbooks/quickbooksError";

const NOW = new Date("2026-01-10T12:00:00.000Z");
const inMinutes = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const rotated: QboTokens = { accessToken: "new-access", refreshToken: "new-refresh", accessExpiresAt: inMinutes(60) };

let database: TestDatabase;
let store: QboConnectionStore;
let refreshed: string[];
let refreshFailure: Error | null;
let provider: AccessTokenProvider;

beforeAll(async () => {
  database = await createTestDatabase();
  store = new QboConnectionStore(database, Buffer.alloc(32, 1));
});
beforeEach(async () => {
  await database.query("TRUNCATE qbo_connection");
  refreshed = [];
  refreshFailure = null;
  const oauth = {
    refresh: async (refreshToken: string) => {
      refreshed.push(refreshToken);
      if (refreshFailure) throw refreshFailure;
      return rotated;
    },
  };
  provider = new AccessTokenProvider(store, oauth, { now: () => NOW });
});
afterAll(() => database.close());

const connect = (expiresInMinutes: number) =>
  store.connect({
    realmId: "9341452",
    accessToken: "old-access",
    refreshToken: "old-refresh",
    accessExpiresAt: inMinutes(expiresInMinutes),
  });

describe("AccessTokenProvider", () => {
  it("returns the stored token while it has more than 5 minutes left", async () => {
    await connect(6);

    await expect(provider.getAccess()).resolves.toEqual({ realmId: "9341452", accessToken: "old-access" });
    expect(refreshed).toEqual([]);
  });

  it("refreshes 5 minutes early and stores the new tokens", async () => {
    await connect(5);

    await expect(provider.getAccess()).resolves.toEqual({ realmId: "9341452", accessToken: "new-access" });
    expect(refreshed).toEqual(["old-refresh"]);
    await expect(store.read()).resolves.toMatchObject(rotated);
  });

  it("makes one refresh call for concurrent callers", async () => {
    await connect(0);

    const results = await Promise.all([provider.getAccess(), provider.getAccess()]);

    expect(results.map((result) => result.accessToken)).toEqual(["new-access", "new-access"]);
    expect(refreshed).toEqual(["old-refresh"]);
  });

  it("refreshes a rejected token once, even when it has not expired", async () => {
    await connect(60);

    const results = await Promise.all([provider.getAccess("old-access"), provider.getAccess("old-access")]);

    expect(results.map((result) => result.accessToken)).toEqual(["new-access", "new-access"]);
    expect(refreshed).toEqual(["old-refresh"]);
  });

  it("fails when QuickBooks was never connected", async () => {
    const error = await provider.getAccess().catch((reason: unknown) => reason);

    expect(error).toMatchObject({ code: "QBO_NOT_CONNECTED" });
    expect(error).not.toBeInstanceOf(DomainError);
  });

  it("asks to reconnect when the refresh token is no longer valid", async () => {
    await connect(0);
    refreshFailure = new QuickBooksError("invalid_grant", 400);

    const error = await provider.getAccess().catch((reason: unknown) => reason);

    expect(error).toMatchObject({ code: "QBO_RECONNECT_REQUIRED" });
    expect(error).not.toBeInstanceOf(DomainError);
  });

  it("passes other refresh errors through", async () => {
    await connect(0);
    refreshFailure = new QuickBooksError("HTTP_503", 503);

    await expect(provider.getAccess()).rejects.toBe(refreshFailure);
  });
});
