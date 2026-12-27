import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/session";
import { isCheckoutEnabled } from "@/lib/checkout/flags";
import { ensureMercadoPagoCheckoutForOrder } from "@/lib/integrations/mercadopago/mp-checkout";

export default async function CheckoutPagarPage({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string }>;
}) {
  if (!isCheckoutEnabled()) redirect("/carrito");

  const user = await requireAuth("/login?redirect=/carrito");
  const { pedido: orderId } = await searchParams;
  if (!orderId) redirect("/carrito");

  // redirect() lanza una excepción: tiene que quedar fuera del try o se tomaría por un error de pago.
  let destination: string;
  try {
    const { checkoutUrl } = await ensureMercadoPagoCheckoutForOrder({
      orderId,
      userEmail: user.email ?? "comprador@tiendapro.net",
      buyerUserId: user.id,
    });
    destination = checkoutUrl;
  } catch (error) {
    console.error("checkout_pagar", error instanceof Error ? error.message : "error");
    destination = `/checkout/pago/error?pedido=${encodeURIComponent(orderId)}`;
  }
  redirect(destination);
}
