import { Suspense } from "react";
import { OrdersPanel } from "./dashboard/orders-panel";
import styles from "./dashboard/dashboard.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <h1>Coupon sync</h1>
      <p className={styles.notice}>
        Demo with fictional data. The QuickBooks connector that creates the sales documents is simulated.
      </p>
      <Suspense fallback={<p className={styles.message}>Loading orders…</p>}>
        <OrdersPanel />
      </Suspense>
    </main>
  );
}
