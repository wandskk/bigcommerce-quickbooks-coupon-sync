import { z } from "zod";
import type { Clock } from "@/lib/types/order.types";
import type { QboTokens } from "@/infra/db/qbo-connection.store";
import { fetchWithTimeout } from "@/lib/utils/fetch.utils";
import { QUICKBOOKS, QuickBooksError } from "./quickbooks-error";

const AUTHORIZE_URL = "https://appcenter.intuit.com/connect/oauth2";
const TOKEN_URL = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
const SCOPE = "com.intuit.quickbooks.accounting";

const tokenSchema = z.object({ access_token: z.string(), refresh_token: z.string(), expires_in: z.number() });
const errorSchema = z.object({ error: z.string() });

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  clock: Clock;
  fetch?: typeof fetch;
}

export class QuickBooksOAuthClient {
  constructor(private readonly config: OAuthConfig) {}

  authorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      response_type: "code",
      scope: SCOPE,
      state,
    });
    return `${AUTHORIZE_URL}?${params}`;
  }

  exchangeCode(code: string): Promise<QboTokens> {
    return this.requestTokens({ grant_type: "authorization_code", code, redirect_uri: this.config.redirectUri });
  }

  refresh(refreshToken: string): Promise<QboTokens> {
    return this.requestTokens({ grant_type: "refresh_token", refresh_token: refreshToken });
  }

  private async requestTokens(form: Record<string, string>): Promise<QboTokens> {
    const { clientId, clientSecret, clock } = this.config;
    const requestedAt = clock.now();
    const init = {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
        Accept: "application/json",
      },
      body: new URLSearchParams(form),
    };
    const response = await fetchWithTimeout(QUICKBOOKS, TOKEN_URL, init, this.config.fetch);
    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const failure = errorSchema.safeParse(body);
      throw new QuickBooksError(failure.data?.error ?? `HTTP_${response.status}`, response.status);
    }
    const tokens = tokenSchema.safeParse(body);
    if (!tokens.success) throw new QuickBooksError("INVALID_RESPONSE", response.status);
    return {
      accessToken: tokens.data.access_token,
      refreshToken: tokens.data.refresh_token,
      accessExpiresAt: new Date(requestedAt.getTime() + tokens.data.expires_in * 1000),
    };
  }
}
