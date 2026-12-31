import type { SupabaseClient } from "@supabase/supabase-js";
import type { CartLine } from "@/lib/checkout/place-order";

/** Códigos que el carrito sabe explicar. Ver CHECKOUT_ERROR_MESSAGES. */
export const CHECKOUT_ERROR_MESSAGES: Record<string, string> = {
  vacio: "Tu carrito está vacío.",
  "checkout-off": "Las compras online todavía no están habilitadas.",
  sesion: "La sesión de compra venció. Volvé a intentarlo.",
  envio: "Completá la dirección de envío.",
  no_disponible: "Uno de los productos ya no está disponible. Revisá tu carrito.",
  stock: "No hay stock suficiente para uno de los productos.",
  cupon: "Ese código de descuento no es válido, ya se usó o venció. Dejalo vacío para seguir sin descuento.",
  piloto: "Este producto de prueba se compra solo, en una unidad y con una cuenta autorizada.",
  pedido: "No pudimos crear el pedido. No se realizó ningún cobro. Volvé a intentarlo.",
};

export class CheckoutError extends Error {
  constructor(readonly code: keyof typeof CHECKOUT_ERROR_MESSAGES) {
    super(CHECKOUT_ERROR_MESSAGES[code]);
    this.name = "CheckoutError";
  }
}

const DB_ERRORS: Record<string, string> = {
  checkout_invalido: "sesion",
  carrito_vacio: "vacio",
  cantidad_invalida: "no_disponible",
  producto_no_disponible: "no_disponible",
  derechos_no_acreditados: "no_disponible",
  stock_insuficiente: "stock",
};

/** Crea pedido, ítems y stock en una transacción. El importe lo calcula la base con sus propios precios. */
export async function createStoreOrder(
  admin: SupabaseClient,
  input: {
    userId: string;
    idempotencyKey: string;
    lines: CartLine[];
    shippingAddress: Record<string, unknown> | null;
    notes: string | null;
  },
): Promise<{ orderId: string; created: boolean }> {
  const { data, error } = await admin.rpc("create_store_order", {
    p_user_id: input.userId,
    p_idempotency_key: input.idempotencyKey,
    p_items: input.lines.map((line) => ({ product_id: line.products?.id, quantity: line.quantity })),
    p_shipping_address: input.shippingAddress,
    p_notes: input.notes,
    p_cart_item_ids: input.lines.map((line) => line.id),
  });

  const payload = data as { order_id?: string; created?: boolean } | null;
  if (error || !payload?.order_id) {
    throw new CheckoutError(DB_ERRORS[error?.message ?? ""] ?? "pedido");
  }
  return { orderId: payload.order_id, created: payload.created === true };
}
