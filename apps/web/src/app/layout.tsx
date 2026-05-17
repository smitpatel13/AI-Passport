import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Passport",
  description: "AI Passport web application scaffold.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

