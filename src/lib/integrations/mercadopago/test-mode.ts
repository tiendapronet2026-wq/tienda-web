import type { SupabaseClient } from "@supabase/supabase-js";
import { DIGITAL_TEST_ORDER_MARKER } from "@/lib/digital/constants";

/** Credencial de prueba de la aplicación de Mercado Pago. Nunca se usa para un pedido real. */
export function mercadoPagoTestToken(): string | null {
  return process.env.MERCADOPAGO_TEST_ACCESS_TOKEN?.trim() || null;
}

/** Pedido de prueba: marcado por el servidor y a nombre de un administrador activo. */
export async function isMercadoPagoTestOrder(
  admin: SupabaseClient,
  order: { user_id: string; notes: string | null },
): Promise<boolean> {
  if (!order.notes?.includes(DIGITAL_TEST_ORDER_MARKER)) return false;
  const { data } = await admin
    .from("profiles")
    .select("role, status")
    .eq("id", order.user_id)
    .maybeSingle<{ role: string; status: string }>();
  return data?.role === "admin" && data.status === "active";
}
