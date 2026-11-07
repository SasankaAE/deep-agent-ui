import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Deep Agent Workspace" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
