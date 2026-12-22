import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import OrdersPanel from "@/components/shared/order/ordersPanel";
import { Card } from "@/components/ui/card";
import { tryNow } from "@/lib/actions/order/tryNow";
import { APP_CONSTANTS } from "@/lib/constants/app";
import { isAdmin } from "@/lib/helpers/admin.helpers";
import ConnectionStatus from "./connectionStatus";

export const metadata: Metadata = {
  title: `Admin | ${APP_CONSTANTS.name}`,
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
      <ConnectionStatus />
      <OrdersPanel retry={tryNow} />
    </>
  );
};

export default AdminPage;
