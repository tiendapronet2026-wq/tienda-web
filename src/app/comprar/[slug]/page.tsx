import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { addToCart } from "@/app/actions/cart";
import { DetalleProducto, type MedioPublico } from "@/components/store/DetalleProducto";
import { Button } from "@/components/ui/Button";
import { getCurrentProfile } from "@/lib/auth/session";
import { cargarCatalogo } from "@/lib/sales/catalogo";
import { createAdminClient } from "@/lib/supabase/admin";
import { opcion } from "@/lib/productos/ficha";
import type { Product } from "@/types/database";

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
    .select("*, categories(*)")
    .eq("slug", slug)
    .maybeSingle<Product>();
  if (!product) notFound();

  const { productos } = await cargarCatalogo(admin, { trackingSrc: "web" });
  // «No mostrar en la tienda» no apaga el enlace directo de un producto publicado.
  const soloEnlace = product.status === "publicado" && product.is_active && opcion(product.commerce, "allow_buy_now");
  const publicado = opcion(product.commerce, "allow_buy_now") && (productos.some((p) => p.id === product.id) || soloEnlace);
  if (!publicado && (await getCurrentProfile())?.role !== "admin") notFound();
  const { data: medios } = await admin.from("product_media").select("id, kind, url").eq("product_id", product.id).order("position");

  async function comprar() {
    "use server";
    await addToCart(product!.id);
    redirect("/carrito");
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      {!publicado && <p className="mb-4 rounded-lg bg-warning-soft p-3 text-sm text-warning">Vista de prueba: este producto no está publicado.</p>}
      <DetalleProducto
        p={product}
        medios={(medios ?? []) as MedioPublico[]}
        accion={
          <div>
            <form action={comprar}>
              <Button type="submit" size="lg" fullWidth>Comprar</Button>
            </form>
            {product.fulfillment_type === "digital" && (
              <p className="mt-2 text-sm text-muted">Descarga digital. Se habilita en Mis compras cuando Mercado Pago confirma el pago.</p>
            )}
          </div>
        }
      />
    </div>
  );
}
