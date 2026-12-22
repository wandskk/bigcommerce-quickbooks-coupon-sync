"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

interface RetryOrderButtonProps {
  orderId: number;
}

const RetryOrderButton = ({ orderId }: RetryOrderButtonProps) => {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending} aria-label={`Try order ${orderId} now`}>
      {pending ? "Trying…" : "Try now"}
    </Button>
  );
};

export default RetryOrderButton;
