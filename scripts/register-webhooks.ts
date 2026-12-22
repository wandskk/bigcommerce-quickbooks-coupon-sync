// Usage: npx tsx --env-file-if-exists=.env.local scripts/register-webhooks.ts <public url>
import { registerWebhooks } from "@/lib/services/bigcommerce/webhookRegistration";
import { readEnv } from "@/lib/validators/env";

async function main() {
  const [publicUrl] = process.argv.slice(2);
  if (!publicUrl) throw new Error("Usage: register-webhooks.ts <public url>");

  const webhooks = await registerWebhooks(
    { storeHash: readEnv("BIGCOMMERCE_STORE_HASH"), accessToken: readEnv("BIGCOMMERCE_ACCESS_TOKEN") },
    { publicUrl, webhookSecret: readEnv("BIGCOMMERCE_WEBHOOK_SECRET") },
  );
  for (const { id, isActive } of webhooks) console.log(`id=${id} is_active=${isActive}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
