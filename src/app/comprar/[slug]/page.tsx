import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { addToCart } from "@/app/actions/cart";
import { ProductImage } from "@/components/ProductImage";
import { Button } from "@/components/ui/Button";
import { getCurrentProfile } from "@/lib/auth/session";
import { cargarCatalogo } from "@/lib/sales/catalogo";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Comprar", robots: { index: false } };

/**
 * Enlace de venta directa: funciona con la tienda cerrada y solo muestra productos autorizados.
 * El administrador puede ver un producto todavía no publicado para probarlo.
 */
export default async function ComprarPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  const { data: product } = await admin
    .from("products")
    .select("id, name, price, description, image_url")
    .eq("slug", slug)
    .eq("is_active", true)
    .eq("fulfillment_type", "digital")
    .gt("price", 0)
    .maybeSingle<{ id: string; name: string; price: number; description: string | null; image_url: string | null }>();
  if (!product) notFound();

  const { productos } = await cargarCatalogo(admin, { trackingSrc: "web" });
  const publicado = productos.some((p) => p.id === product.id);
  if (!publicado && (await getCurrentProfile())?.role !== "admin") notFound();

  async function comprar() {
    "use server";
    await addToCart(product!.id);
    redirect("/carrito");
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-8 px-6 py-10 md:grid-cols-2">
      <div className="relative aspect-square overflow-hidden rounded-[var(--radius-xl)] border border-border bg-surface-muted">
        <ProductImage src={product.image_url} alt={product.name} className="object-contain" sizes="(max-width: 768px) 100vw, 50vw" priority />
      </div>
      <div>
        {!publicado && <p className="mb-3 rounded-lg bg-warning-soft p-3 text-sm text-warning">Vista de prueba: este producto no está publicado.</p>}
        <h1 className="text-3xl font-bold tracking-tight">{product.name}</h1>
        <p className="mt-3 text-3xl font-bold text-brand">{formatPrice(product.price)}</p>
        {product.description && <p className="mt-4 leading-relaxed text-text-secondary">{product.description}</p>}
        <p className="mt-4 text-sm text-muted">Descarga digital. Se habilita en Mis compras cuando Mercado Pago confirma el pago.</p>
        <form action={comprar} className="mt-6">
          <Button type="submit" size="lg" fullWidth>Comprar</Button>
        </form>
      </div>
    </div>
  );
}
