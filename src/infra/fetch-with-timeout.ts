import { errorDetails } from "../application/error-details";

const TIMEOUT_MS = 10_000;

// The service gave no answer: it timed out or could not be reached.
export class NoResponseError extends Error {
  constructor(
    readonly service: string,
    readonly code: string,
  ) {
    super(`${service} did not respond: ${code}`);
    this.name = "NoResponseError";
  }
}

export async function fetchWithTimeout(
  service: string,
  url: string,
  init: RequestInit,
  send: typeof fetch = fetch,
): Promise<Response> {
  try {
    return await send(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new NoResponseError(service, errorDetails(error).code);
  }
}
