import { Pool, type PoolClient } from "pg";

const TIMEOUT_MS = 10_000;

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Database extends Queryable {
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
}

// pg gives no code to its own failures (timeouts, lost connections), and only codes are logged.
class DatabaseConnectionError extends Error {
  readonly service = "postgres";
  readonly code = "CONNECTION_FAILED";

  constructor(cause: Error) {
    super(cause.message, { cause });
    this.name = "DatabaseConnectionError";
  }
}

function withCode(error: unknown): unknown {
  return error instanceof Error && !("code" in error) ? new DatabaseConnectionError(error) : error;
}

async function run<T extends Row>(on: Pool | PoolClient, text: string, params?: unknown[]): Promise<T[]> {
  try {
    return (await on.query<T>(text, params)).rows;
  } catch (error) {
    throw withCode(error);
  }
}

export class PgDatabase implements Database {
  constructor(private readonly pool: Pool) {
    // Without a listener, an idle connection dropped by the server would crash the process.
    pool.on("error", () => console.error("Postgres idle connection lost"));
  }

  static connect(connectionString: string): PgDatabase {
    return new PgDatabase(
      new Pool({ connectionString, connectionTimeoutMillis: TIMEOUT_MS, query_timeout: TIMEOUT_MS }),
    );
  }

  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]> {
    return run<T>(this.pool, text, params);
  }

  async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    const client = await this.pool.connect().catch((error: unknown) => {
      throw withCode(error);
    });
    let broken = false;
    // The pool stops listening to a client in use, so a connection dropped between queries would crash the process.
    const onError = () => {
      broken = true;
    };
    client.on("error", onError);
    try {
      await run(client, "BEGIN");
      const result = await fn({
        query: <R extends Row = Row>(text: string, params?: unknown[]) => run<R>(client, text, params),
      });
      await run(client, "COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {
        broken = true;
      });
      throw error;
    } finally {
      client.off("error", onError);
      client.release(broken);
    }
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
