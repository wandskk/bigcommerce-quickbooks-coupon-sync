import { Suspense } from "react";
import OrdersPanel from "@/components/shared/order/ordersPanel";
import { Card } from "@/components/ui/card";

const Homepage = () => {
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Orders and their coupons</h1>
        <p className="mt-1 text-muted-foreground">
          Demo with fictional data. The QuickBooks connector that creates the sales documents is simulated.
        </p>
      </div>
      <Suspense fallback={<Card>Loading orders…</Card>}>
        <OrdersPanel />
      </Suspense>
    </div>
  );
};

export default Homepage;
