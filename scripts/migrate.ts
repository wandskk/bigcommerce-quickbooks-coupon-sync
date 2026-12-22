import { PgDatabase } from "../src/infra/db/database";
import { readSchema } from "../src/infra/db/read-schema";
import { readEnv } from "../src/infra/env";

async function migrate(): Promise<void> {
  const database = PgDatabase.connect(readEnv("DATABASE_URL"));
  try {
    await database.query(await readSchema());
    console.log("Schema applied");
  } finally {
    await database.close();
  }
}

void migrate();
