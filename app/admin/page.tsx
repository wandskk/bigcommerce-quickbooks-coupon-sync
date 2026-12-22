import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { errorDetails } from "@/lib/utils/error.utils";
import { isAdmin } from "@/lib/helpers/admin.helpers";
import { getQboTokens } from "@/lib/services/container";
import { OrdersPanel } from "@/app/dashboard/orders-panel";
import styles from "@/app/dashboard/dashboard.module.css";
import { tryNow } from "@/lib/actions/order/tryNow";

export const metadata: Metadata = { title: "Admin | Coupon sync" };

async function readConnectionState(): Promise<string> {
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
}

async function AdminContent() {
  if (!isAdmin(await headers())) return <p className={styles.message}>Admin access required.</p>;

  return (
    <>
      <p>
        QuickBooks: <strong>{await readConnectionState()}</strong>.{" "}
        {/* A plain link: the route redirects to another site. */}
        <a href="/api/quickbooks/connect">Connect to QuickBooks</a>
      </p>
      <OrdersPanel retry={tryNow} />
    </>
  );
}

export default function AdminPage() {
  return (
    <main className={styles.page}>
      <h1>Coupon sync admin</h1>
      <Suspense fallback={<p className={styles.message}>Loading…</p>}>
        <AdminContent />
      </Suspense>
    </main>
  );
}
