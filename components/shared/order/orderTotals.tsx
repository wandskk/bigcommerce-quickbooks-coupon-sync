import { Card } from "@/components/ui/card";
import type { DashboardTotal } from "@/lib/types/dashboard.types";
import OrderStatusBadge from "./orderStatusBadge";

interface OrderTotalsProps {
  totals: DashboardTotal[];
}

const OrderTotals = ({ totals }: OrderTotalsProps) => {
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {totals.map(({ status, label, count }) => (
        <Card key={status}>
          <dt>
            <OrderStatusBadge status={status} label={label} />
          </dt>
          <dd className="mt-3 text-3xl font-semibold tabular-nums">{count}</dd>
        </Card>
      ))}
    </dl>
  );
};

export default OrderTotals;
