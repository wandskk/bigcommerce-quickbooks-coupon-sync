import type { Metadata } from "next";
import { APP_CONSTANTS } from "@/lib/constants/app";
import "@/assets/styles/globals.css";

export const metadata: Metadata = {
  title: APP_CONSTANTS.name,
  description: APP_CONSTANTS.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
