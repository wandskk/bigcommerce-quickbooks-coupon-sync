import { getQboTokens } from "@/lib/services/container";
import type { ConnectionState } from "@/lib/types/quickbooks.types";
import { errorDetails } from "@/lib/utils/error.utils";

export async function getConnectionState(): Promise<ConnectionState> {
  try {
    // Asks for a token instead of looking for a row: a connection that can no longer renew is not one.
    await getQboTokens().getAccess();
    return "connected";
  } catch (error) {
    const details = errorDetails(error);
    if (details.code === "QBO_NOT_CONNECTED") return "not_connected";
    if (details.code === "QBO_RECONNECT_REQUIRED") return "reconnect_required";
    console.error(JSON.stringify({ event: "qbo_state_failed", ...details }));
    return "unknown";
  }
}
