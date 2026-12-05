import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zapier — Your automations",
  description: "A local Zapier-inspired workflow automation reference.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
