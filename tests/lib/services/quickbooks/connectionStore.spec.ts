import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { QboConnectionStore, type QboConnection } from "@/lib/services/quickbooks/connectionStore";
import { createTestDatabase, type TestDatabase } from "@/tests/helpers/testDatabase";

const connection: QboConnection = {
  realmId: "9341452",
  accessToken: "plain-access-token",
  refreshToken: "plain-refresh-token",
  accessExpiresAt: new Date("2026-01-10T13:00:00.000Z"),
};
const rotated = {
  accessToken: "new-access-token",
  refreshToken: "new-refresh-token",
  accessExpiresAt: new Date("2026-01-10T14:00:00.000Z"),
};

let database: TestDatabase;
let store: QboConnectionStore;

beforeAll(async () => {
  database = await createTestDatabase();
  store = new QboConnectionStore(database, Buffer.alloc(32, 1));
});
beforeEach(() => database.query("TRUNCATE qbo_connection"));
afterAll(() => database.close());

describe("QboConnectionStore", () => {
  it("reads null before the first connection", async () => {
    expect(await store.read()).toBeNull();
    expect(await store.withLockedConnection(async (current) => ({ value: current }))).toBeNull();
  });

  it("round trips a connection, keeping the tokens encrypted in the table", async () => {
    await store.connect(connection);

    expect(await store.read()).toEqual(connection);
    const [row] = await database.query("SELECT access_token, refresh_token FROM qbo_connection");
    expect(JSON.stringify(row)).not.toContain("plain-");
  });

  it("keeps a single row when connecting again", async () => {
    await store.connect(connection);
    await store.connect({ ...connection, realmId: "555" });

    expect(await database.query("SELECT realm_id FROM qbo_connection")).toEqual([{ realm_id: "555" }]);
  });

  it("stores the tokens returned under the lock and hands back the value", async () => {
    await store.connect(connection);

    const value = await store.withLockedConnection(async (current) => ({
      value: current?.accessToken,
      tokens: rotated,
    }));

    expect(value).toBe("plain-access-token");
    expect(await store.read()).toEqual({ ...connection, ...rotated });
  });

  it("changes nothing when the callback fails", async () => {
    await store.connect(connection);

    await expect(
      store.withLockedConnection(async () => {
        throw new Error("REFRESH_FAILED");
      }),
    ).rejects.toThrow("REFRESH_FAILED");

    expect(await store.read()).toEqual(connection);
  });

  it("makes a concurrent caller wait and see the new tokens", async () => {
    await store.connect(connection);

    const seen = await Promise.all(
      [1, 2].map(() =>
        store.withLockedConnection(async (current) => ({ value: current?.refreshToken, tokens: rotated })),
      ),
    );

    expect(seen).toEqual(["plain-refresh-token", "new-refresh-token"]);
  });
});
