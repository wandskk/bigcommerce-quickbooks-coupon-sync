import { errorDetails } from "@/lib/utils/error.utils";
import { getOrderSyncs } from "@/lib/services/container";
import { buildDashboard, DASHBOARD_LIMIT, type Dashboard } from "./view-model";

export async function loadDashboard(): Promise<Dashboard | null> {
  try {
    return buildDashboard(await getOrderSyncs().listRecent(DASHBOARD_LIMIT));
  } catch (error) {
    console.error(JSON.stringify({ event: "dashboard_failed", ...errorDetails(error) }));
    return null;
  }
}
