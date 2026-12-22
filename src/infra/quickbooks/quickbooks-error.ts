export const QUICKBOOKS = "quickbooks";

// Only the status and the service's error code are kept: its messages may echo request data.
export class QuickBooksError extends Error {
  readonly service = QUICKBOOKS;

  constructor(
    readonly code: string,
    readonly status?: number,
  ) {
    super(`quickbooks request failed: ${[status, code].filter(Boolean).join(" ")}`);
    this.name = "QuickBooksError";
  }
}
