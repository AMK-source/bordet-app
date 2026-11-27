import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bordet — good places, together",
  description: "Keep your group’s restaurant list, ratings, and favorite food memories together.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
