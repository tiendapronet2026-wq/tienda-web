import { CheckoutError } from "@/lib/checkout/create-order";
import type { CartLine } from "@/lib/checkout/place-order";
import {
  PILOT_DIGITAL_1000_ORDER_MARKER,
  PILOT_DIGITAL_1000_PRICE_ARS,
  PILOT_DIGITAL_1000_SKU,
  PILOT_DIGITAL_1000_SLUG,
} from "@/lib/digital/constants";

export function isPilotDigital1000Enabled(): boolean {
  return process.env.TIENDAPRO_PILOT_DIGITAL_1000_ENABLED === "1";
}

/**
 * Solo compran el piloto las cuentas de TIENDAPRO_PILOT_ALLOWED_EMAILS (separadas por coma) con el email confirmado.
 * Sin lista, no compra nadie.
 */
export function isPilotDigital1000Buyer(
  user: { email?: string | null; email_confirmed_at?: string | null } | null | undefined,
): boolean {
  if (!isPilotDigital1000Enabled() || !user?.email || !user.email_confirmed_at) return false;
  const allowed = (process.env.TIENDAPRO_PILOT_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(user.email.toLowerCase());
}

export function isPilotDigital1000Sku(sku: string | null | undefined): boolean {
  return sku === PILOT_DIGITAL_1000_SKU;
}

export function isPilotDigital1000Slug(slug: string | null | undefined): boolean {
  return slug === PILOT_DIGITAL_1000_SLUG;
}

export function cartContainsPilotDigital1000(lines: CartLine[]): boolean {
  return lines.some((line) => isPilotDigital1000Sku(line.products?.sku ?? null));
}

/** Producto piloto: cuenta autorizada, sin otros productos, una unidad y precio canónico. */
export function assertPilotDigital1000CheckoutAllowed(
  lines: CartLine[],
  user: Parameters<typeof isPilotDigital1000Buyer>[0],
): void {
  if (!cartContainsPilotDigital1000(lines)) return;
  const [line] = lines;
  const canonical =
    Math.round(Number(line.products?.price) * 100) === Math.round(PILOT_DIGITAL_1000_PRICE_ARS * 100);
  if (!isPilotDigital1000Buyer(user) || lines.length !== 1 || line.quantity !== 1 || !canonical) {
    throw new CheckoutError("piloto");
  }
}

export function mergePilotOrderMarker(notes: string | null | undefined): string {
  const marker = PILOT_DIGITAL_1000_ORDER_MARKER;
  if (notes?.includes(marker)) return notes.trim();
  return `${marker} ${notes ?? ""}`.trim();
}
