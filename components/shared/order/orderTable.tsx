import { Button } from "@/components/ui/button";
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

interface OrderTableProps {
  rows: DashboardRow[];
  // Only the admin page passes it: without it, the table has no Action column.
  retry?: RetryAction;
}

const COLUMNS = ["Order", "Status", "Coupons", "Attempts", "Document", "Last update", "Reason"];

const OrderTable = ({ rows, retry }: OrderTableProps) => {
  return (
    <Table>
      <TableCaption>
        Up to {ORDER_CONSTANTS.dashboardLimit} orders: failed and expired first, then the most recently updated. Totals
        count the orders listed.
      </TableCaption>
      <TableHeader>
        <tr>
          {COLUMNS.map((column) => (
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
      <TableRowHeader label="Order">{row.orderId}</TableRowHeader>
      <TableCell label="Status">
        <OrderStatusBadge status={row.status} label={row.statusLabel} />
      </TableCell>
      <TableCell label="Coupons">{row.couponCodes || "-"}</TableCell>
      <TableCell label="Attempts">{row.attempts}</TableCell>
      <TableCell label="Document">{row.document ?? "-"}</TableCell>
      <TableCell label="Last update">
        <time dateTime={row.updatedAtIso}>{row.updatedAt}</time>
      </TableCell>
      <TableCell label="Reason">{row.reason ?? "-"}</TableCell>
      {retry && <TableCell label="Action">{row.canTry && <TryNowForm orderId={row.orderId} retry={retry} />}</TableCell>}
    </TableRow>
  );
};

const TryNowForm = ({ orderId, retry }: { orderId: number; retry: RetryAction }) => {
  return (
    <form action={retry}>
      <input type="hidden" name="orderId" value={orderId} />
      <Button type="submit" aria-label={`Try order ${orderId} now`}>
        Try now
      </Button>
    </form>
  );
};

export default OrderTable;
