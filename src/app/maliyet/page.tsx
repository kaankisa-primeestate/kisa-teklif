import type { Metadata } from "next";
import MaliyetIstemci from "@/components/maliyet/MaliyetIstemci";

export const metadata: Metadata = { title: "Kısa İnşaat · Maliyet", description: "Aşama aşama bina maliyeti hesabı" };

export default function Page() {
  return <MaliyetIstemci />;
}
