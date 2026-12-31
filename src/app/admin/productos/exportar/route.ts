import { requireAdmin } from "@/lib/auth/session";
import { aCsv } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/types/database";

export async function GET() {
  await requireAdmin();
  const { data, error } = await (await createClient()).from("products").select("*, categories(name)").order("name").limit(2000);
  if (error) return new Response("No se pudo exportar.", { status: 500 });
  const csv = aCsv((data as Product[]).map((p) => ({
    sku: p.sku, nombre: p.name, tipo: p.product_type, estado: p.status, precio: p.price, precio_promocional: p.promo_price,
    costo: p.cost_price, stock: p.track_stock ? p.stock : "", categoria: p.categories?.name, marca: p.brand,
    etiquetas: (p.tags ?? []).join("|"), descripcion_breve: p.short_description, descripcion: p.description,
  })));
  return new Response(`\uFEFF${csv}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="catalogo-tienda-pro.csv"', "Cache-Control": "no-store" },
  });
}
