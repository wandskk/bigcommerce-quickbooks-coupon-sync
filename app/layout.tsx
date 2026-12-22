import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Coupon sync",
  description: "Demo dashboard: coupon codes of BigCommerce orders written to their QuickBooks documents.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
