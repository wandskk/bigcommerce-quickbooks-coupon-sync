import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getQboTokens } from "@/lib/services/container";
import { errorDetails } from "@/lib/utils/error.utils";

const readConnectionState = async (): Promise<string> => {
  try {
    // Asks for a token instead of looking for a row: a connection that can no longer renew is not one.
    await getQboTokens().getAccess();
    return "connected";
  } catch (error) {
    const details = errorDetails(error);
    if (details.code === "QBO_NOT_CONNECTED") return "not connected";
    if (details.code === "QBO_RECONNECT_REQUIRED") return "disconnected, connect again";
    console.error(JSON.stringify({ event: "qbo_state_failed", ...details }));
    return "unknown, it could not be read";
  }
};

const ConnectionStatus = async () => {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <p>
        QuickBooks: <strong>{await readConnectionState()}</strong>
      </p>
      {/* A plain link: the route redirects to another site and must not be prefetched. */}
      <a href="/api/quickbooks/connect" className={buttonStyles}>
        Connect to QuickBooks
      </a>
    </Card>
  );
};

export default ConnectionStatus;
