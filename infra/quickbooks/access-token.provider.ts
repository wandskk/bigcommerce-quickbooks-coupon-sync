import type { Clock } from "@/lib/types/order.types";
import type { QboConnection, QboConnectionStore } from "@/infra/db/qbo-connection.store";
import type { QuickBooksOAuthClient } from "./oauth-client";
import { QuickBooksError } from "./quickbooks-error";

const REFRESH_EARLY_MS = 5 * 60 * 1000;

export interface QboAccess {
  realmId: string;
  accessToken: string;
}

export class AccessTokenProvider {
  constructor(
    private readonly store: Pick<QboConnectionStore, "read" | "withLockedConnection">,
    private readonly oauth: Pick<QuickBooksOAuthClient, "refresh">,
    private readonly clock: Clock,
  ) {}

  // `rejectedToken` is a token QuickBooks answered 401 to: it is replaced even if it has not expired,
  // unless another caller already did.
  async getAccess(rejectedToken?: string): Promise<QboAccess> {
    const stored = connected(await this.store.read());
    if (this.isUsable(stored, rejectedToken)) return access(stored);

    return this.store.withLockedConnection(async (current) => {
      const locked = connected(current);
      if (this.isUsable(locked, rejectedToken)) return { value: access(locked) };

      const tokens = await this.refresh(locked.refreshToken);
      return { value: access({ ...locked, ...tokens }), tokens };
    });
  }

  private isUsable({ accessToken, accessExpiresAt }: QboConnection, rejectedToken?: string): boolean {
    return (
      accessToken !== rejectedToken && accessExpiresAt.getTime() - this.clock.now().getTime() > REFRESH_EARLY_MS
    );
  }

  private async refresh(refreshToken: string) {
    try {
      return await this.oauth.refresh(refreshToken);
    } catch (error) {
      if (error instanceof QuickBooksError && error.code === "invalid_grant") {
        throw new QuickBooksError("QBO_RECONNECT_REQUIRED", error.status);
      }
      throw error;
    }
  }
}

function connected(connection: QboConnection | null): QboConnection {
  if (!connection) throw new QuickBooksError("QBO_NOT_CONNECTED");
  return connection;
}

function access({ realmId, accessToken }: QboConnection): QboAccess {
  return { realmId, accessToken };
}
