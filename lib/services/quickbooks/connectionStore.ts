import type { Database, Queryable } from "@/db/database";
import { decrypt, encrypt } from "@/lib/utils/crypto.utils";

export interface QboTokens {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
}

export interface QboConnection extends QboTokens {
  realmId: string;
}

type QboConnectionRow = {
  realm_id: string;
  access_token: string;
  refresh_token: string;
  access_expires_at: Date;
};

export class QboConnectionStore {
  constructor(
    private readonly database: Database,
    private readonly encryptionKey: Buffer,
  ) {}

  read(): Promise<QboConnection | null> {
    return this.select(this.database);
  }

  async connect(connection: QboConnection): Promise<void> {
    await this.database.query(
      `INSERT INTO qbo_connection (realm_id, access_token, refresh_token, access_expires_at, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (id) DO UPDATE SET realm_id = $1, access_token = $2, refresh_token = $3,
         access_expires_at = $4, updated_at = now()`,
      [connection.realmId, ...this.seal(connection)],
    );
  }

  // Holds the row lock while `fn` runs, so only one caller at a time can spend the refresh token.
  // Tokens returned by `fn` are stored before the lock is released; if it throws, nothing changes.
  withLockedConnection<T>(
    fn: (connection: QboConnection | null) => Promise<{ value: T; tokens?: QboTokens }>,
  ): Promise<T> {
    return this.database.transaction(async (tx) => {
      const { value, tokens } = await fn(await this.select(tx, "FOR UPDATE"));
      if (tokens) {
        await tx.query(
          `UPDATE qbo_connection SET access_token = $1, refresh_token = $2, access_expires_at = $3,
             updated_at = now()`,
          this.seal(tokens),
        );
      }
      return value;
    });
  }

  private seal({ accessToken, refreshToken, accessExpiresAt }: QboTokens): unknown[] {
    return [encrypt(accessToken, this.encryptionKey), encrypt(refreshToken, this.encryptionKey), accessExpiresAt];
  }

  private async select(on: Queryable, lock: "" | "FOR UPDATE" = ""): Promise<QboConnection | null> {
    const [row] = await on.query<QboConnectionRow>(
      `SELECT realm_id, access_token, refresh_token, access_expires_at FROM qbo_connection ${lock}`,
    );
    if (!row) return null;
    return {
      realmId: row.realm_id,
      accessToken: decrypt(row.access_token, this.encryptionKey),
      refreshToken: decrypt(row.refresh_token, this.encryptionKey),
      accessExpiresAt: row.access_expires_at,
    };
  }
}
