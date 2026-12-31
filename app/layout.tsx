import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wallpaper Studio — wallpapers for every screen",
  description: "Original digital wallpaper packs for phone and desktop screens.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
