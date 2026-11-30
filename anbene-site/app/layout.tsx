import type { Metadata, Viewport } from "next";
import AppShell from "@/components/app-shell";
import { CartProvider } from "@/components/cart-store";
import { WishlistProvider } from "@/components/wishlist-store";
import "./globals.css";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "ANBENE | Everyday finds, made simple",
  description: "Explore the ANBENE everyday shopping experience.",
  icons: {
    icon: basePath + "/favicon.svg",
    shortcut: basePath + "/favicon.svg",
  },
  manifest: basePath + "/site.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#171717",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><CartProvider><WishlistProvider><AppShell>{children}</AppShell></WishlistProvider></CartProvider></body>
    </html>
  );
}
