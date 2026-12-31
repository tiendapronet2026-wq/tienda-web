import { PlatformHome } from "@/components/platform/PlatformHome";

export const metadata = { robots: { index: false } };

/** Portada anterior (showroom de la plataforma): se conserva fuera del inicio de la tienda. */
export default function PlataformaPage() {
  return <PlatformHome />;
}
