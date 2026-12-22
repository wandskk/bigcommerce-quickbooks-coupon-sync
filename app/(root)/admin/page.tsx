import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import OrdersPanel from "@/components/shared/order/ordersPanel";
import { Card } from "@/components/ui/card";
import { retryOrderNow } from "@/lib/actions/order";
import { isAdmin } from "@/lib/helpers/admin.helpers";
import ConnectionStatus from "./connectionStatus";

export const metadata: Metadata = {
  title: "Admin",
};

const AdminPage = () => {
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <Suspense fallback={<Card>Loading…</Card>}>
        <AdminContent />
      </Suspense>
    </div>
  );
};

const AdminContent = async () => {
  if (!isAdmin(await headers())) return <Card>Admin access required.</Card>;

  return (
    <>
      <Suspense fallback={<Card>Checking QuickBooks…</Card>}>
        <ConnectionStatus />
      </Suspense>
      <Suspense fallback={<Card>Loading orders…</Card>}>
        <OrdersPanel retry={retryOrderNow} />
      </Suspense>
    </>
  );
};

export default AdminPage;
