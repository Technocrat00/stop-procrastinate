import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Unblock Me — one small step",
  description: "A calm anti-procrastination buddy powered by Sarvam AI.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
