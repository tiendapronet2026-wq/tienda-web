import type { CatalogoComercial, ProductoOfrecible } from "@/lib/sales/catalogo";

export type SalesBotIntent =
  | "SALUDO"
  | "CATALOGO"
  | "PRECIO"
  | "PRODUCTO"
  | "ENTREGA"
  | "PAGO"
  | "COMPRAR"
  | "YA_PAGUE"
  | "PEDIDO"
  | "COMPROBANTE"
  | "SOPORTE"
  | "HUMANO"
  | "FALLBACK";

export type SalesBotResponderContext = CatalogoComercial & {
  /** Producto que la persona nombró en el mensaje, si lo hay */
  elegido: ProductoOfrecible | null;
  consecutiveFallbacks: number;
};

export interface SalesBotResponder {
  classifyIntent(text: string): SalesBotIntent;
  reply(intent: SalesBotIntent, ctx: SalesBotResponderContext): string;
  shouldOfferHandoff(intent: SalesBotIntent, consecutiveFallbacks: number, ctx: SalesBotResponderContext): boolean;
}
