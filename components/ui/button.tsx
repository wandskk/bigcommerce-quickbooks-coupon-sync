import type { ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/utils";

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap disabled:cursor-default disabled:opacity-60",
  {
    variants: {
      variant: {
        outline: "border border-border-strong bg-transparent hover:bg-accent",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  },
);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = ({ className, variant, ...props }: ButtonProps) => (
  <button className={cn(buttonVariants({ variant }), className)} {...props} />
);
