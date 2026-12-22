import { PgDatabase } from "@/db/database";
import { readSchema } from "@/db/readSchema";
import { readEnv } from "@/lib/validators/env";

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
