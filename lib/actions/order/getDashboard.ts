import { errorDetails } from "@/lib/utils/error.utils";
import { getOrderSyncs } from "@/lib/services/container";
import type { Dashboard } from "@/lib/types/dashboard.types";
import { buildDashboard } from "@/lib/utils/dashboard.utils";
import { ORDER_CONSTANTS } from "@/lib/constants/order";

export async function getDashboard(): Promise<Dashboard | null> {
  try {
    return buildDashboard(await getOrderSyncs().listRecent(ORDER_CONSTANTS.dashboardLimit));
  } catch (error) {
    console.error(JSON.stringify({ event: "dashboard_failed", ...errorDetails(error) }));
    return null;
  }
}
