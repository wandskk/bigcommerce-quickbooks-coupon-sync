// Database over an in-memory PGlite with the real schema, for the specs.
import { PGlite } from "@electric-sql/pglite";
import type { Database, Row } from "@/db/database";
import { readSchema } from "@/db/readSchema";

export type TestDatabase = Database & { close(): Promise<void> };

export async function createTestDatabase(): Promise<TestDatabase> {
  const pglite = new PGlite();
  await pglite.exec(await readSchema());

  return {
    query: async <T extends Row>(text: string, params?: unknown[]) => (await pglite.query<T>(text, params)).rows,
    transaction: <T>(fn: Parameters<Database["transaction"]>[0]) =>
      pglite.transaction((tx) =>
        fn({ query: async <R extends Row>(text: string, params?: unknown[]) => (await tx.query<R>(text, params)).rows }),
      ) as Promise<T>,
    close: () => pglite.close(),
  };
}
