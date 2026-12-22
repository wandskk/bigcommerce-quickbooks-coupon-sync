import { Badge, type BadgeVariant } from "@/components/ui/badge";
import type { OrderSyncStatus } from "@/lib/services/order/orderSync";

interface OrderStatusBadgeProps {
  status: OrderSyncStatus;
  label: string;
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

const OrderStatusBadge = ({ status, label }: OrderStatusBadgeProps) => {
  const { variant, symbol } = STATUS_STYLES[status];

  return (
    <Badge variant={variant} className="justify-self-start">
      <span aria-hidden="true">{symbol}</span>
      {label}
    </Badge>
  );
};

export default OrderStatusBadge;
