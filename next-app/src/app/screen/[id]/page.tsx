import type { Metadata } from "next";
import { ScreenInner } from "./ScreenInner";

export const metadata: Metadata = { title: "Ёлка — экран зала" };

export default function Page() {
  return <ScreenInner />;
}
