import { connection } from "next/server";
import { Card } from "@/components/ui/card";
import { getDashboard } from "@/lib/actions/order/getDashboard";
import type { RetryAction } from "@/lib/types/dashboard.types";
import OrderTable from "./orderTable";
import OrderTotals from "./orderTotals";

interface OrdersPanelProps {
  retry?: RetryAction;
}

const OrdersPanel = async ({ retry }: OrdersPanelProps) => {
  // Orders change at any time, so they are read for each request and never at build time.
  await connection();
  const dashboard = await getDashboard();

  if (!dashboard) {
    return <Card role="alert">The database could not be reached. Reload the page in a moment.</Card>;
  }

  if (dashboard.rows.length === 0) {
    return <Card>No orders yet. They show up here as soon as the store sends them.</Card>;
  }

  return (
    <div className="grid gap-6">
      <OrderTotals totals={dashboard.totals} />
      <OrderTable rows={dashboard.rows} retry={retry} />
    </div>
  );
};

export default OrdersPanel;
