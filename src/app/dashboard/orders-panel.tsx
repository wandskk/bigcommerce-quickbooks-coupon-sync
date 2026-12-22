import { connection } from "next/server";
import { loadDashboard } from "./load-dashboard";
import { OrdersView } from "./orders-view";

export async function OrdersPanel({ retry }: { retry?: (data: FormData) => Promise<void> }) {
  // Orders change at any time, so they are read for each request and never at build time.
  await connection();
  return <OrdersView dashboard={await loadDashboard()} retry={retry} />;
}
