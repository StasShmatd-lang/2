import type { Metadata, Viewport } from "next";
import { JoinInner } from "./JoinInner";

export const metadata: Metadata = { title: "Повесь себя на ёлку 🎄" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, themeColor: "#07101f" };

export default function Page() {
  return <JoinInner />;
}
