import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { Dashboard, DashboardRow } from "@/lib/types/dashboard.types";
import styles from "./dashboard.module.css";

type RetryAction = (data: FormData) => Promise<void>;

function OrderRow({ row, retry }: { row: DashboardRow; retry?: RetryAction }) {
  return (
    <tr>
      <th scope="row" data-label="Order">
        {row.orderId}
      </th>
      <td data-label="Status">
        <span className={`${styles.status} ${styles[row.status]}`}>{row.statusLabel}</span>
      </td>
      <td data-label="Coupons">{row.couponCodes || "-"}</td>
      <td data-label="Attempts">{row.attempts}</td>
      <td data-label="Document">{row.document ?? "-"}</td>
      <td data-label="Last update">
        <time dateTime={row.updatedAtIso}>{row.updatedAt}</time>
      </td>
      <td data-label="Reason">{row.reason ?? "-"}</td>
      {retry && (
        <td data-label="Action">
          {row.canTry && (
            <form action={retry}>
              <input type="hidden" name="orderId" value={row.orderId} />
              <button type="submit" className={styles.button} aria-label={`Try order ${row.orderId} now`}>
                Try now
              </button>
            </form>
          )}
        </td>
      )}
    </tr>
  );
}

export function OrdersView({ dashboard, retry }: { dashboard: Dashboard | null; retry?: RetryAction }) {
  if (!dashboard) {
    return (
      <p role="alert" className={styles.message}>
        The database could not be reached. Reload the page in a moment.
      </p>
    );
  }
  if (dashboard.rows.length === 0) {
    return <p className={styles.message}>No orders yet. They show up here as soon as the store sends them.</p>;
  }
  return (
    <>
      <dl className={styles.totals}>
        {dashboard.totals.map(({ status, label, count }) => (
          <div key={status}>
            <dt className={`${styles.status} ${styles[status]}`}>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      <table className={styles.table}>
        <caption>
          Up to {ORDER_CONSTANTS.dashboardLimit} orders: failed and expired first, then the most recently updated. Totals count the
          orders listed.
        </caption>
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Status</th>
            <th scope="col">Coupons</th>
            <th scope="col">Attempts</th>
            <th scope="col">Document</th>
            <th scope="col">Last update</th>
            <th scope="col">Reason</th>
            {retry && <th scope="col">Action</th>}
          </tr>
        </thead>
        <tbody>
          {dashboard.rows.map((row) => (
            <OrderRow key={row.orderId} row={row} retry={retry} />
          ))}
        </tbody>
      </table>
    </>
  );
}
