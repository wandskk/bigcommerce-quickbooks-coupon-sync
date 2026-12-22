import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { OrderSyncStatus } from "@/lib/services/order/orderSync";

interface OrderStatusBadgeProps {
  status: OrderSyncStatus;
}

// The symbol tells the statuses apart without relying on color.
const STATUS_STYLES: Record<OrderSyncStatus, { variant: BadgeVariant; symbol: string }> = {
  received: { variant: "info", symbol: "○" },
  waiting_document: { variant: "warning", symbol: "◐" },
  synced: { variant: "success", symbol: "✓" },
  no_coupon: { variant: "default", symbol: "–" },
  expired: { variant: "caution", symbol: "!" },
  failed: { variant: "destructive", symbol: "✕" },
};

const OrderStatusBadge = ({ status }: OrderStatusBadgeProps) => {
  const { variant, symbol } = STATUS_STYLES[status];

  return (
    <Badge variant={variant} className="justify-self-start">
      <span aria-hidden="true">{symbol}</span>
      {ORDER_CONSTANTS.statusLabels[status]}
    </Badge>
  );
};

export default OrderStatusBadge;
