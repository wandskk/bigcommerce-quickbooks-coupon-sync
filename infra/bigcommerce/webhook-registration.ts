import { z } from "zod";
import { bigCommerceRequest, type BigCommerceConfig } from "./bigcommerce-api";
import { ORDER_SCOPES } from "@/lib/validators/webhook";
import { SECRET_HEADER } from "./webhook-verifier";

const WEBHOOK_PATH = "/api/webhooks/bigcommerce";

const listSchema = z.object({ data: z.array(z.object({ id: z.number().int(), destination: z.string() })) });
const savedSchema = z.object({ data: z.object({ id: z.number().int(), is_active: z.boolean() }) });

export async function registerWebhooks(
  config: BigCommerceConfig,
  { publicUrl, webhookSecret }: { publicUrl: string; webhookSecret: string },
): Promise<{ id: number; isActive: boolean }[]> {
  const destination = webhookDestination(publicUrl);
  const registered = [];
  for (const scope of ORDER_SCOPES) {
    const { data: hooks } = await bigCommerceRequest(
      config,
      `v3/hooks?scope=${encodeURIComponent(scope)}`,
      listSchema,
    );
    // The list has every webhook of the API account, so one with another destination belongs to something else.
    const existing = hooks.find((hook) => hook.destination === destination);
    const { data } = await bigCommerceRequest(config, existing ? `v3/hooks/${existing.id}` : "v3/hooks", savedSchema, {
      method: existing ? "PUT" : "POST",
      body: { scope, destination, is_active: true, headers: { [SECRET_HEADER]: webhookSecret } },
    });
    registered.push({ id: data.id, isActive: data.is_active });
  }
  return registered;
}

// BigCommerce only delivers to https on port 443; URL drops the default port, so any port left is another one.
function webhookDestination(publicUrl: string): string {
  const url = URL.parse(publicUrl);
  if (url?.protocol !== "https:" || url.port) throw new Error("The public URL must be an https URL on port 443");
  return new URL(WEBHOOK_PATH, url).href;
}
