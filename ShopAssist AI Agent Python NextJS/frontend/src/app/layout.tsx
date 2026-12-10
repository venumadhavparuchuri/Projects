import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ShopAssist · AI support agent",
  description: "A customer-support agent that uses tools, follows store policy and asks before it acts.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full">{children}</body>
    </html>
  );
}
