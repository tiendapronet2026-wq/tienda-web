import type { SupabaseClient } from "@supabase/supabase-js";
import { DIGITAL_TEST_ORDER_MARKER } from "@/lib/digital/constants";
import { MERCADOPAGO_TOKEN_URL } from "@/lib/integrations/mercadopago/config";

export type TestToken = { token: string } | { error: string };

/**
 * Credencial de prueba. Nunca se usa para un pedido real y nunca se muestra.
 * Sin variable cargada, se pide a Mercado Pago con los datos de la aplicación y `test_token`;
 * solo se acepta si la respuesta es inequívocamente de prueba.
 */
export async function mercadoPagoTestToken(): Promise<TestToken> {
  const fixed = process.env.MERCADOPAGO_TEST_ACCESS_TOKEN?.trim();
  if (fixed) return { token: fixed };
  const clientId = process.env.MERCADOPAGO_CLIENT_ID?.trim();
  const clientSecret = process.env.MERCADOPAGO_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return { error: "faltan los datos de la aplicación" };
  const res = await fetch(MERCADOPAGO_TOKEN_URL, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "client_credentials",
      test_token: true,
    }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; live_mode?: boolean; message?: string };
  if (!res.ok || !body.access_token) return { error: `sin credencial de prueba (${res.status} ${body.message ?? ""})`.trim() };
  if (!body.access_token.startsWith("TEST-") && body.live_mode !== false) {
    return { error: "Mercado Pago no devolvió una credencial de prueba" };
  }
  return { token: body.access_token };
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
