import { z } from "zod";
import { fetchWithTimeout } from "@/infra/fetch-with-timeout";
import type { AccessTokenProvider, QboAccess } from "./access-token.provider";
import { QUICKBOOKS, QuickBooksError } from "./quickbooks-error";

const BASE_URLS = {
  sandbox: "https://sandbox-quickbooks.api.intuit.com",
  production: "https://quickbooks.api.intuit.com",
};

const faultSchema = z.object({ Fault: z.object({ Error: z.tuple([z.object({ code: z.string() })], z.unknown()) }) });

export interface QuickBooksConfig {
  environment: keyof typeof BASE_URLS;
  tokens: Pick<AccessTokenProvider, "getAccess">;
  fetch?: typeof fetch;
}

export class QuickBooksClient {
  constructor(private readonly config: QuickBooksConfig) {}

  // `path` is relative to the connected company. A body makes it a POST.
  async request<T>(path: string, schema: z.ZodType<T>, body?: object): Promise<T> {
    const access = await this.config.tokens.getAccess();
    let response = await this.send(access, path, body);
    // A 401 means nothing was done, so repeating the request is safe, writes included.
    if (response.status === 401) {
      response = await this.send(await this.config.tokens.getAccess(access.accessToken), path, body);
    }

    const answer: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const fault = faultSchema.safeParse(answer);
      throw new QuickBooksError(fault.data?.Fault.Error[0].code ?? `HTTP_${response.status}`, response.status);
    }
    const parsed = schema.safeParse(answer);
    if (!parsed.success) throw new QuickBooksError("INVALID_RESPONSE", response.status);
    return parsed.data;
  }

  private send({ realmId, accessToken }: QboAccess, path: string, body?: object): Promise<Response> {
    const url = `${BASE_URLS[this.config.environment]}/v3/company/${realmId}/${path}`;
    const init = {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    };
    return fetchWithTimeout(QUICKBOOKS, url, init, this.config.fetch);
  }
}
