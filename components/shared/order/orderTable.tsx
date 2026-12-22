import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from "@/components/ui/table";
import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { DashboardRow, RetryAction } from "@/lib/types/dashboard.types";
import OrderStatusBadge from "./orderStatusBadge";
import RetryOrderButton from "./retryOrderButton";

interface OrderTableProps {
  rows: DashboardRow[];
  // Only the admin page passes it: without it, the table has no Action column.
  retry?: RetryAction;
}

const { columns } = ORDER_CONSTANTS;

const OrderTable = ({ rows, retry }: OrderTableProps) => {
  return (
    <Table>
      <TableCaption>
        Up to {ORDER_CONSTANTS.dashboardLimit} orders: failed and expired first, then the most recently updated. Totals
        count the orders listed.
      </TableCaption>
      <TableHeader>
        <tr role="row">
          {Object.values(columns).map((column) => (
            <TableHead key={column}>{column}</TableHead>
          ))}
          {retry && <TableHead>Action</TableHead>}
        </tr>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <OrderRow key={row.orderId} row={row} retry={retry} />
        ))}
      </TableBody>
    </Table>
  );
};

const OrderRow = ({ row, retry }: { row: DashboardRow; retry?: RetryAction }) => {
  return (
    <TableRow>
      <TableRowHeader label={columns.order}>{row.orderId}</TableRowHeader>
      <TableCell label={columns.status}>
        <OrderStatusBadge status={row.status} label={row.statusLabel} />
      </TableCell>
      <TableCell label={columns.coupons}>{row.couponCodes || "-"}</TableCell>
      <TableCell label={columns.attempts}>{row.attempts}</TableCell>
      <TableCell label={columns.document}>{row.document ?? "-"}</TableCell>
      <TableCell label={columns.lastUpdate}>
        <time dateTime={row.updatedAtIso}>{row.updatedAt}</time>
      </TableCell>
      <TableCell label={columns.reason}>{row.reason ?? "-"}</TableCell>
      {retry && (
        <TableCell label="Action">
          {row.canRetry ? <RetryOrderForm orderId={row.orderId} retry={retry} /> : "-"}
        </TableCell>
      )}
    </TableRow>
  );
};

const RetryOrderForm = ({ orderId, retry }: { orderId: number; retry: RetryAction }) => {
  return (
    <form action={retry}>
      <input type="hidden" name="orderId" value={orderId} />
      <RetryOrderButton orderId={orderId} />
    </form>
  );
};

export default OrderTable;
