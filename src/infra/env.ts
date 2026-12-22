import { z } from "zod";

const required = z.string().min(1);
// Chosen by whoever deploys, and each one alone guards a public endpoint.
const secret = z.string().min(16);

const variables = z.object({
  DATABASE_URL: required,
  BIGCOMMERCE_STORE_HASH: required,
  BIGCOMMERCE_ACCESS_TOKEN: required,
  BIGCOMMERCE_CLIENT_SECRET: required,
  BIGCOMMERCE_WEBHOOK_SECRET: secret,
  QBO_CLIENT_ID: required,
  QBO_CLIENT_SECRET: required,
  QBO_REDIRECT_URI: z.url(),
  QBO_ENVIRONMENT: z.enum(["sandbox", "production"]),
  // May be empty, for a connector that numbers documents with the bare order id.
  QBO_DOC_NUMBER_PREFIX: z.string().default("BC-"),
  TOKEN_ENCRYPTION_KEY: z
    .base64()
    .transform((value) => Buffer.from(value, "base64"))
    .refine((key) => key.length === 32),
  ADMIN_PASSWORD: secret,
  CRON_SECRET: secret,
});

class InvalidEnvError extends Error {
  readonly code: string;

  constructor(name: string) {
    super(`Missing or invalid env variable: ${name}`);
    this.name = "InvalidEnvError";
    this.code = `INVALID_ENV_${name}`;
  }
}

type Env = z.infer<typeof variables>;

// One variable at a time, on use: a build or a script must not require the ones it never reads.
export function readEnv<Name extends keyof Env>(name: Name): Env[Name] {
  const parsed = variables.shape[name].safeParse(process.env[name]);
  if (!parsed.success) throw new InvalidEnvError(name);
  return parsed.data as Env[Name];
}
