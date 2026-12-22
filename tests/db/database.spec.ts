import { EventEmitter } from "node:events";
import type { Pool } from "pg";
import { describe, expect, it } from "vitest";
import { PgDatabase } from "@/db/database";

function fakePool(failOn?: string, failure = new Error("QUERY_FAILED")) {
  const statements: string[] = [];
  const releases: unknown[] = [];
  const client = Object.assign(new EventEmitter(), {
    query: async (text: string) => {
      statements.push(text);
      if (text === failOn) throw failure;
      return { rows: [{ id: 1 }] };
    },
    release: (destroy?: boolean) => releases.push(destroy),
  });
  const pool = { connect: async () => client, query: client.query, on: () => pool } as unknown as Pool;
  return { database: new PgDatabase(pool), client, statements, releases };
}

describe("PgDatabase.transaction", () => {
  it("commits on one client and returns it to the pool", async () => {
    const { database, statements, releases } = fakePool();

    const rows = await database.transaction((tx) => tx.query("SELECT 1"));

    expect(rows).toEqual([{ id: 1 }]);
    expect(statements).toEqual(["BEGIN", "SELECT 1", "COMMIT"]);
    expect(releases).toEqual([false]);
  });

  it("rolls back and rethrows the original error", async () => {
    const { database, statements, releases } = fakePool("SELECT 1");

    await expect(database.transaction((tx) => tx.query("SELECT 1"))).rejects.toThrow("QUERY_FAILED");

    expect(statements).toEqual(["BEGIN", "SELECT 1", "ROLLBACK"]);
    expect(releases).toEqual([false]);
  });

  it("discards the client when the rollback fails too", async () => {
    const { database, releases } = fakePool("ROLLBACK");

    await expect(
      database.transaction(async () => {
        throw new Error("WORK_FAILED");
      }),
    ).rejects.toThrow("WORK_FAILED");

    expect(releases).toEqual([true]);
  });

  it("survives a connection dropped between queries and leaves no listener behind", async () => {
    const { database, client, releases } = fakePool();

    await database.transaction(async () => {
      // An "error" event without a listener throws, which would end the process.
      client.emit("error", new Error("Connection terminated unexpectedly"));
    });

    expect(client.listenerCount("error")).toBe(0);
    expect(releases).toEqual([true]);
  });
});

describe("PgDatabase errors", () => {
  it("gives a code to the errors pg leaves without one, such as its timeouts", async () => {
    const { database } = fakePool("SELECT 1", new Error("Query read timeout"));

    await expect(database.query("SELECT 1")).rejects.toMatchObject({ service: "postgres", code: "CONNECTION_FAILED" });
  });

  it("keeps an error that has a code", async () => {
    const failure = Object.assign(new Error("duplicate key"), { code: "23505" });
    const { database } = fakePool("SELECT 1", failure);

    await expect(database.query("SELECT 1")).rejects.toBe(failure);
  });
});
