"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuth, getCurrentProfile } from "@/lib/auth/session";
import { getCartItems } from "@/app/actions/cart";
import { isCheckoutEnabled } from "@/lib/checkout/flags";
import { reloadCartLinesFromCatalog } from "@/lib/checkout/cart-catalog";
import { DIGITAL_TEST_ORDER_MARKER } from "@/lib/digital/constants";
import { CheckoutError, createStoreOrder } from "@/lib/checkout/create-order";
import { cuponVigente } from "@/lib/crm/cupones";
import { cartRequiresShipping, type ShippingInput } from "@/lib/checkout/place-order";
import { isMercadoPagoOrdersCheckoutEnabled } from "@/lib/integrations/mercadopago/flags";
import { shouldUseMercadoPagoOrdersCheckout } from "@/lib/integrations/mercadopago/mp-checkout";
import { isSalesTrackingSrc } from "@/lib/sales/channels";
import { mergeSalesAttributionIntoNotes } from "@/lib/sales/checkout-attribution";
import {
  SALES_ATTRIBUTION_COOKIE_CID,
  SALES_ATTRIBUTION_COOKIE_SRC,
} from "@/lib/sales/attribution";
import {
  assertPilotDigital1000CheckoutAllowed,
  cartContainsPilotDigital1000,
  mergePilotOrderMarker,
} from "@/lib/digital/pilot-digital-1000";

function smokeMarkerAllowed(role: string | undefined): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return process.env.TIENDAPRO_DIGITAL_SMOKE_ENABLED === "1" && role === "admin";
}

function parseShipping(formData: FormData): ShippingInput {
  const street = String(formData.get("street") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const state = String(formData.get("state") ?? "").trim();
  const postalCode = String(formData.get("postal_code") ?? "").trim();
  const country = String(formData.get("country") ?? "AR").trim() || "AR";
  const notes = String(formData.get("notes") ?? "").trim();

  if (street.length < 3 || city.length < 2 || state.length < 2 || postalCode.length < 3) {
    throw new CheckoutError("envio");
  }

  return { street, city, state, postalCode, country, notes: notes || undefined };
}

async function createOrderFromCart(formData: FormData): Promise<string> {
  const user = await requireAuth("/login?redirect=/checkout");
  const profile = await getCurrentProfile();
  const idempotencyKey = String(formData.get("idempotency_key") ?? "").trim();
  if (idempotencyKey.length < 8) throw new CheckoutError("sesion");

  const admin = createAdminClient();

  // Doble envío del formulario: el carrito ya se vació, pero el pedido existe.
  const { data: existing } = await admin
    .from("orders")
    .select("id")
    .eq("checkout_idempotency_key", idempotencyKey)
    .eq("user_id", user.id)
    .maybeSingle<{ id: string }>();
  if (existing) return nextStep(admin, existing.id);

  const rawItems = await getCartItems();
  if (!rawItems.length) throw new CheckoutError("vacio");

  const lines = await reloadCartLinesFromCatalog(
    admin,
    rawItems.filter((row) => row.products) as Parameters<typeof reloadCartLinesFromCatalog>[1],
  ).catch(() => {
    throw new CheckoutError("no_disponible");
  });
  assertPilotDigital1000CheckoutAllowed(lines, user);

  const requiresShipping = cartRequiresShipping(lines);
  const shipping = requiresShipping ? parseShipping(formData) : null;

  // La marca de prueba interna solo la pone el servidor.
  let notes: string | null = shipping?.notes?.replaceAll(DIGITAL_TEST_ORDER_MARKER, "").trim() || null;
  const cookieStore = await cookies();
  const salesCid = cookieStore.get(SALES_ATTRIBUTION_COOKIE_CID)?.value;
  const salesSrc = cookieStore.get(SALES_ATTRIBUTION_COOKIE_SRC)?.value;
  if (salesCid && isSalesTrackingSrc(salesSrc)) {
    notes = mergeSalesAttributionIntoNotes(notes, salesSrc, salesCid);
  }
  if (smokeMarkerAllowed(profile?.role) && formData.get("digital_test") === "1" && !requiresShipping) {
    notes = `${DIGITAL_TEST_ORDER_MARKER} ${notes ?? ""}`.trim();
  }
  if (cartContainsPilotDigital1000(lines)) {
    notes = mergePilotOrderMarker(notes);
  }

  // Un código mal escrito frena antes de crear el pedido, con el carrito intacto.
  const codigo = String(formData.get("coupon") ?? "").trim().toUpperCase().slice(0, 40);
  if (codigo && (await cuponVigente(admin, user.id))?.code !== codigo) throw new CheckoutError("cupon");

  const { orderId } = await createStoreOrder(admin, {
    userId: user.id,
    idempotencyKey,
    lines,
    notes,
    shippingAddress: shipping
      ? {
          street: shipping.street,
          city: shipping.city,
          state: shipping.state,
          postal_code: shipping.postalCode,
          country: shipping.country,
          recipient: profile ? `${profile.first_name} ${profile.last_name}`.trim() : user.email,
        }
      : null,
  });

  if (codigo) {
    // Si no se pudo aplicar, el pedido queda a precio completo y se ve antes de pagar.
    const { error } = await admin.rpc("apply_loyalty_coupon", { p_order_id: orderId, p_user_id: user.id, p_code: codigo });
    if (error) console.warn("cupon_no_aplicado", orderId);
  }

  revalidatePath("/carrito");
  revalidatePath("/admin/pedidos");
  return shouldUseMercadoPagoOrdersCheckout(lines)
    ? `/checkout/pagar?pedido=${orderId}`
    : `/checkout/confirmacion?pedido=${orderId}`;
}

/** Un pedido digital que ya existía y sigue impago continúa al pago; el resto, a su confirmación. */
async function nextStep(admin: ReturnType<typeof createAdminClient>, orderId: string): Promise<string> {
  const { data } = await admin
    .from("orders")
    .select("status, order_items(products(fulfillment_type))")
    .eq("id", orderId)
    .maybeSingle<{ status: string; order_items: { products: { fulfillment_type: string } | null }[] }>();
  const digital = data?.order_items.length
    ? data.order_items.every((item) => item.products?.fulfillment_type === "digital")
    : false;
  const unpaid = data?.status === "pending" || data?.status === "awaiting_payment";
  return digital && unpaid && isMercadoPagoOrdersCheckoutEnabled()
    ? `/checkout/pagar?pedido=${orderId}`
    : `/checkout/confirmacion?pedido=${orderId}`;
}

export async function placeOrder(formData: FormData) {
  if (!isCheckoutEnabled()) redirect("/carrito?error=checkout-off");

  // redirect() funciona lanzando una excepción de Next: solo se capturan los errores propios.
  let destination: string;
  try {
    destination = await createOrderFromCart(formData);
  } catch (error) {
    if (!(error instanceof CheckoutError)) throw error;
    destination = `/carrito?error=${error.code}`;
  }
  redirect(destination);
}
