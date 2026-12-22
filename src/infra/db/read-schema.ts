import { readFile } from "node:fs/promises";

export function readSchema(): Promise<string> {
  return readFile(new URL("./schema.sql", import.meta.url), "utf8");
}
