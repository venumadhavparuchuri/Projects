import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocChat · Ask your documents",
  description: "Upload PDFs and get answers with citations to the exact page.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full">{children}</body>
    </html>
  );
}
