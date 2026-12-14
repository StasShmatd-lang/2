import type { Metadata } from "next";
// Fonts are bundled with the app (no Google Fonts at build or at the party: works offline-ish and on any Wi-Fi).
import "@fontsource/onest/400.css";
import "@fontsource/onest/500.css";
import "@fontsource/onest/600.css";
import "@fontsource/onest/700.css";
import "@fontsource/onest/800.css";
import "@fontsource/playfair-display/700.css";
import "@fontsource/playfair-display/800.css";
import "@fontsource/playfair-display/700-italic.css";
import "@fontsource/caveat/600.css";
import "@fontsource/caveat/700.css";
import "@fontsource/unbounded/700.css";
import "@fontsource/unbounded/800.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ёлка Live — фото гостей на ёлке",
  description: "Интерактив для праздника: гости сканируют QR, делают селфи — и их лица появляются шариками на большой ёлке.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <head>
        <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🎄</text></svg>" />
      </head>
      <body>{children}</body>
    </html>
  );
}
