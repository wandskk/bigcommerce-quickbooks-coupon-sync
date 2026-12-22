export interface ErrorDetails {
  code: string;
  service?: string;
  status?: number;
}

// What a log line may say about an error: messages can carry customer data, so they are left out.
export function errorDetails(error: unknown): ErrorDetails {
  if (!(error instanceof Error)) return { code: "UNEXPECTED" };
  // A failed fetch keeps its code in the cause; a timeout has only a name.
  const code = textIn(error, "code") ?? textIn(error.cause, "code") ?? error.name;
  const service = textIn(error, "service");
  return {
    code: code === "Error" ? "UNEXPECTED" : code,
    ...(service && { service }),
    ...("status" in error && typeof error.status === "number" && { status: error.status }),
  };
}

function textIn(value: unknown, key: string): string | undefined {
  const found: unknown = typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
  return typeof found === "string" ? found : undefined;
}
