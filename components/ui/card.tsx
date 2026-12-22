import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/utils";

export const Card = ({ className, ...props }: HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("rounded-lg border bg-card p-4 shadow-xs", className)} {...props} />
);
