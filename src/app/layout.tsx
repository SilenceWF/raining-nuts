import type { Metadata, Viewport } from "next";
import "@fontsource/bangers/400.css";
import "@fontsource-variable/fredoka/index.css";
import "@fontsource/comfortaa/500.css";
import "@fontsource/comfortaa/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nutty Year's Eve – The Great Nut Catch",
  description: "Catch the nuts and dried fruits, dodge the flaming coal, climb the leaderboard!",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#070b26",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
