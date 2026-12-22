import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/utils";

export const buttonStyles =
  "inline-flex cursor-pointer items-center rounded-md border border-border-strong bg-transparent px-3 py-1.5 text-sm font-medium whitespace-nowrap hover:bg-accent";

export const Button = ({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button className={cn(buttonStyles, className)} {...props} />
);
