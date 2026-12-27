import type { Metadata } from "next";
import { PlatformHome } from "@/components/platform/PlatformHome";
import { Proximamente } from "@/components/site/Proximamente";
import { sitioPublicoAbierto } from "@/lib/site/modo-publico";

export function generateMetadata(): Metadata {
  if (sitioPublicoAbierto()) return {};
  const title = "Tienda Pro | Próximamente";
  const description = "Tienda Pro. Próximamente.";
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, siteName: "Tienda Pro", images: ["/brand/kit/05_web/vista_previa_1200x630.jpg"] },
  };
}

export default function HomePage() {
  return sitioPublicoAbierto() ? <PlatformHome /> : <Proximamente />;
}
