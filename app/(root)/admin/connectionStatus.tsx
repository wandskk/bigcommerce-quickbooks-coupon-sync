import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getConnectionState } from "@/lib/actions/quickbooks";
import { QUICKBOOKS_CONSTANTS } from "@/lib/constants/quickbooks";

const ConnectionStatus = async () => {
  const state = await getConnectionState();

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <p>
        QuickBooks: <strong>{QUICKBOOKS_CONSTANTS.connectionLabels[state]}</strong>
      </p>
      {/* A plain link: the route redirects to another site and must not be prefetched. */}
      <a href="/api/quickbooks/connect" className={buttonVariants()}>
        Connect to QuickBooks
      </a>
    </Card>
  );
};

export default ConnectionStatus;
