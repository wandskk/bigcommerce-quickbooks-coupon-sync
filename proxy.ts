import type { NextRequest } from "next/server";
import { isAdmin, unauthorized } from "@/lib/helpers/admin.helpers";

// A page cannot answer with the 401 that makes the browser ask for the password. The page and its action check
// it again on their own.
export function proxy(request: NextRequest): Response | undefined {
  if (!isAdmin(request.headers)) return unauthorized();
}

export const config = { matcher: "/admin/:path*" };
