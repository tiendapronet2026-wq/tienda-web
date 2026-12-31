import type { SupabaseClient } from "@supabase/supabase-js";

export type EventoProducto =
  | "producto_creado"
  | "archivos_cargados"
  | "imagenes_cargadas"
  | "enviado_a_revision"
  | "publicado"
  | "propuesta_promocion";

/**
 * Único punto de arranque del circuito comercial (orden 2027, sección 11): la ficha anota lo que pasó
 * y la Dirección General lo reparte entre los profesionales. Si falla, la carga del producto sigue.
 */
export async function avisarAlEquipo(db: SupabaseClient, productId: string, event: EventoProducto, detail: Record<string, unknown> = {}) {
  const { error } = await db.from("product_events").insert({ product_id: productId, event, detail });
  if (error) console.error("product_events", error.code);
}
