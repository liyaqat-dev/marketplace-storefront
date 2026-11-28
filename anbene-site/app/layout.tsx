import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "ANBENE | Considered finds. Everyday good.", description: "Thoughtfully chosen essentials for everyday living.", icons: { icon: "/favicon.svg" }, manifest: "/site.webmanifest", themeColor: "#171717" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
