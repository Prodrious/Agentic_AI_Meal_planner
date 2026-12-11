import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RasoiAgent — Indian Meal Prep Planner",
  description:
    "Agentic AI meal prep planner for Kerala, North Indian, and South Indian cuisines with INR budget auditing and step-by-step recipes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-[#fcfaf5] text-stone-900">
        {children}
      </body>
    </html>
  );
}
