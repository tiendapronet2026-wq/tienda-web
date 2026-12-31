import type { SupabaseClient } from "@supabase/supabase-js";
import { venceElDia } from "@/lib/crm/cupones";
import { formatSalesAttributionNotes } from "@/lib/sales/checkout-attribution";

/**
 * Estado real del último pedido hecho desde el enlace de esta conversación.
 * No busca por nombre, teléfono ni correo: eso dejaría ver compras ajenas.
 */
export async function estadoDeSuPedido(admin: SupabaseClient, src: string, token: string): Promise<string | null> {
  if (!/^[a-f0-9]+$/i.test(token)) return null;
  const { data } = await admin
    .from("orders")
    .select("id, status")
    .like("notes", `%${formatSalesAttributionNotes(src, token)}%`)
    .order("created_at", { ascending: false })
    .limit(1);
  const pedido = data?.[0] as { id: string; status: string } | undefined;
  if (!pedido) return null;
  const n = `Tu pedido ${pedido.id.slice(0, 8)}`;
  if (pedido.status === "pending" || pedido.status === "awaiting_payment") {
    return `${n} todavía no tiene el pago acreditado. Cuando Mercado Pago lo confirme, se habilita en Mis compras.`;
  }
  if (pedido.status === "cancelled") return `${n} figura cancelado. Una persona lo puede revisar con vos.`;
  if (pedido.status === "refunded") return `${n} figura devuelto.`;

  const { data: cupones } = await admin
    .from("crm_coupons")
    .select("code, percent, expires_at")
    .eq("source_order_id", pedido.id)
    .is("used_order_id", null)
    .is("voided_at", null)
    .gt("expires_at", new Date().toISOString())
    .limit(1);
  const c = cupones?.[0] as { code: string; percent: number; expires_at: string } | undefined;
  const regalo = c ? ` Tenés ${c.percent}% en tu próxima compra con el código ${c.code}, hasta el ${venceElDia(c.expires_at)}.` : "";
  return `${n} tiene el pago acreditado. Lo descargás desde Mis compras, con la cuenta que usaste.${regalo}`;
}
