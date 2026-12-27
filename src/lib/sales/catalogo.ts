import type { SupabaseClient } from "@supabase/supabase-js";
import { getSiteUrl } from "@/lib/cart/session";
import { buildTrackedOfferUrl } from "@/lib/sales/tracking";
import { sitioPublicoAbierto } from "@/lib/site/modo-publico";
import { formatPrice } from "@/lib/utils";

export type ProductoOfrecible = {
  id: string;
  name: string;
  priceFormatted: string;
  /** null mientras la tienda pública está cerrada */
  url: string | null;
};

export type CatalogoComercial = { productos: ProductoOfrecible[]; categorias: string[] };

/**
 * Lo único que el asistente puede ofrecer: productos digitales a la venta, visibles,
 * con precio, derechos acreditados y archivo de entrega activo.
 */
export async function cargarCatalogo(
  admin: SupabaseClient,
  opts: { trackingSrc: string; trackingToken?: string },
): Promise<CatalogoComercial> {
  const [productos, categorias] = await Promise.all([
    admin
      .from("products")
      .select("id, name, slug, price")
      .eq("is_active", true)
      .eq("catalog_visible", true)
      .eq("fulfillment_type", "digital")
      .gt("price", 0)
      .order("name")
      .limit(50),
    admin.from("categories").select("name").eq("is_active", true).order("sort_order").limit(20),
  ]);
  if (productos.error || categorias.error) throw new Error("catalog_unavailable");

  const filas = (productos.data ?? []) as { id: string; name: string; slug: string; price: number }[];
  const ids = filas.map((p) => p.id);
  let habilitados = new Set<string>();
  if (ids.length) {
    const [derechos, entregas] = await Promise.all([
      admin.from("digital_inventory").select("product_id").in("product_id", ids).in("rights_status", ["acreditado", "propio"]),
      admin.from("digital_delivery_resources").select("product_id").in("product_id", ids).eq("active", true),
    ]);
    if (derechos.error || entregas.error) throw new Error("catalog_unavailable");
    const conEntrega = new Set((entregas.data ?? []).map((r) => r.product_id as string));
    habilitados = new Set((derechos.data ?? []).map((r) => r.product_id as string).filter((id) => conEntrega.has(id)));
  }

  const sitio = getSiteUrl().replace(/\/$/, "");
  return {
    categorias: (categorias.data ?? []).map((c) => c.name as string),
    productos: filas
      .filter((p) => habilitados.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        priceFormatted: formatPrice(Number(p.price)),
        url: sitioPublicoAbierto()
          ? buildTrackedOfferUrl(`${sitio}/productos/${p.slug}`, opts.trackingSrc, opts.trackingToken)
          : null,
      })),
  };
}

const plano = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** El producto que la persona nombró: la mayoría de las palabras largas de su nombre. */
export function productoNombrado(texto: string, productos: ProductoOfrecible[]): ProductoOfrecible | null {
  const palabras = new Set(plano(texto).split(/[^a-z0-9]+/));
  let mejor: ProductoOfrecible | null = null;
  let puntaje = 0;
  for (const p of productos) {
    const claves = plano(p.name).split(/[^a-z0-9]+/).filter((w) => w.length > 3);
    const aciertos = claves.filter((w) => palabras.has(w)).length;
    if (aciertos > puntaje && aciertos * 2 >= claves.length) [mejor, puntaje] = [p, aciertos];
  }
  return mejor;
}
