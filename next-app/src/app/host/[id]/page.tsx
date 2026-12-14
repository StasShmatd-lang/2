import type { Metadata, Viewport } from "next";
import { HostInner } from "./HostInner";

export const metadata: Metadata = { title: "Ёлка — панель ведущего" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#07101f" };

export default function Page() {
  return <HostInner />;
}
