import type { z } from "zod";
import { fetchWithTimeout } from "@/infra/fetch-with-timeout";

const SERVICE = "bigcommerce";

export interface BigCommerceConfig {
  storeHash: string;
  accessToken: string;
  fetch?: typeof fetch;
}

// BigCommerce has no error codes and its messages may echo request data, so only the status is kept.
export class BigCommerceError extends Error {
  readonly service = SERVICE;

  constructor(
    readonly status: number,
    readonly code: string = `HTTP_${status}`,
  ) {
    super(`bigcommerce request failed: ${status} ${code}`);
    this.name = "BigCommerceError";
  }
}

export async function bigCommerceRequest<T>(
  config: BigCommerceConfig,
  path: string,
  schema: z.ZodType<T>,
  { method = "GET", body }: { method?: "GET" | "POST" | "PUT"; body?: object } = {},
): Promise<T> {
  const url = `https://api.bigcommerce.com/stores/${config.storeHash}/${path}`;
  const init = {
    method,
    headers: {
      "X-Auth-Token": config.accessToken,
      Accept: "application/json",
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body && JSON.stringify(body),
  };
  const response = await fetchWithTimeout(SERVICE, url, init, config.fetch);
  if (!response.ok) throw new BigCommerceError(response.status);

  try {
    const text = await response.text();
    // An empty answer (204 included) reaches the schema as null.
    return schema.parse(text ? JSON.parse(text) : null);
  } catch {
    throw new BigCommerceError(response.status, "INVALID_RESPONSE");
  }
}
