import type { z } from "zod";
import { envSchema } from "./schemas";

class InvalidEnvError extends Error {
  readonly code: string;

  constructor(name: string) {
    super(`Missing or invalid env variable: ${name}`);
    this.name = "InvalidEnvError";
    this.code = `INVALID_ENV_${name}`;
  }
}

type Env = z.infer<typeof envSchema>;

// One variable at a time, on use: a build or a script must not require the ones it never reads.
export function readEnv<Name extends keyof Env>(name: Name): Env[Name] {
  const parsed = envSchema.shape[name].safeParse(process.env[name]);
  if (!parsed.success) throw new InvalidEnvError(name);
  return parsed.data as Env[Name];
}
