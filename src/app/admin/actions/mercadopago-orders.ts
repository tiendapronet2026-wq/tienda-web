"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicSiteUrl } from "@/lib/integrations/integration-service";
import { syncMercadoPagoOrderAndFulfill } from "@/lib/integrations/mercadopago/order-fulfillment";
import { createMercadoPagoCheckoutOrder } from "@/lib/integrations/mercadopago/orders-api";
import { isMercadoPagoTestOrder, mercadoPagoTestToken } from "@/lib/integrations/mercadopago/test-mode";

const back = (orderId: string, result: string) =>
  `/admin/pedidos/${encodeURIComponent(orderId)}?mp=${encodeURIComponent(result)}`;

/** Vuelve a preguntar a Mercado Pago y aplica lo que responda (pago, devolución o nada). */
export async function reconcileOrder(orderId: string): Promise<void> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("mp_order_id")
    .eq("id", orderId)
    .maybeSingle<{ mp_order_id: string | null }>();
  let result = "sin pago iniciado";
  if (order?.mp_order_id) {
    result = await syncMercadoPagoOrderAndFulfill(order.mp_order_id, admin)
      .then((r) => r.reason)
      .catch((e: Error) => e.message);
  }
  revalidatePath(`/admin/pedidos/${orderId}`);
  redirect(back(orderId, result));
}

/** Pago con credenciales de prueba: no mueve dinero y no usa el interruptor de cobro público. */
export async function payInTestMode(orderId: string): Promise<void> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, user_id, notes, status, total, discount, currency, order_items(product_name, unit_price, quantity, line_total)")
    .eq("id", orderId)
    .maybeSingle();
  if (!order || !["pending", "awaiting_payment"].includes(order.status)) {
    redirect(back(orderId, "no se puede probar este pedido"));
  }
  if (!(await isMercadoPagoTestOrder(admin, order))) redirect(back(orderId, "no es un pedido de prueba"));
  const token = mercadoPagoTestToken();
  if (!token) redirect(back(orderId, "falta la credencial del vendedor de prueba"));

  const money = (n: number) => Number(n).toFixed(2);
  const page = `${getPublicSiteUrl()}/admin/pedidos/${order.id}`;
  let destination: string;
  try {
    const created = await createMercadoPagoCheckoutOrder({
      accessToken: token,
      idempotencyKey: `tp-test-${order.id}`,
      externalReference: order.id,
      totalAmount: money(order.total),
      currency: order.currency,
      payerEmail: "test@testuser.com",
      // Con descuento va un solo renglón: la suma de los renglones debe coincidir con el total.
      items: (Number(order.discount) > 0
        ? [{ product_name: "Pedido con descuento", unit_price: order.total, quantity: 1, line_total: order.total }]
        : order.order_items
      ).map((it) => ({
        title: it.product_name,
        unit_price: money(it.unit_price),
        quantity: it.quantity,
        unit_measure: "unit",
        total_amount: money(it.line_total),
      })),
      backUrls: { success: page, pending: page, failure: page },
    });
    const { error } = await admin
      .from("orders")
      .update({
        status: "awaiting_payment",
        payment_provider: "mercadopago",
        mp_order_id: created.id,
        mp_status: created.status ?? null,
        mp_status_detail: created.statusDetail ?? null,
      })
      .eq("id", order.id);
    destination = error ? back(orderId, "no se pudo registrar el pago de prueba") : created.checkoutUrl;
  } catch (e) {
    destination = back(orderId, (e as Error).message);
  }
  redirect(destination);
}
