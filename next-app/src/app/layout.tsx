import type { Metadata } from "next";
import "./globals.css";

// Fonts load in the browser from Google Fonts.
// (Lesson: next/font/google downloads them during the build and sometimes broke the Vercel deploy.)
const FONTS_CSS =
  "https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700;800&family=Unbounded:wght@600;700;800&family=Caveat:wght@600;700&display=swap";

export const metadata: Metadata = {
  title: "Ёлка Live — фото гостей на ёлке",
  description: "Интерактив для праздника: гости сканируют QR, делают селфи — и их лица появляются шариками на большой ёлке.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={FONTS_CSS} />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🎄</text></svg>" />
      </head>
      <body>{children}</body>
    </html>
  );
}
