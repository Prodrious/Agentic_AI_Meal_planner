import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "rasoidash — Groceries delivered in 10 minutes",
  description:
    "10-minute grocery delivery in India with integrated Kerala, North Indian, and South Indian meal planning.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-white text-[#1c1c1c]">
        {children}
      </body>
    </html>
  );
}
