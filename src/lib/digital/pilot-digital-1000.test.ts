import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertPilotDigital1000CheckoutAllowed,
  cartContainsPilotDigital1000,
  isPilotDigital1000Buyer,
  isPilotDigital1000Enabled,
} from "@/lib/digital/pilot-digital-1000";
import { PILOT_DIGITAL_1000_SKU } from "@/lib/digital/constants";

const line = (sku: string, price: number, quantity = 1) => ({
  id: sku,
  quantity,
  products: {
    id: sku,
    name: sku,
    sku,
    price,
    stock: 0,
    track_stock: false,
    is_active: true,
    fulfillment_type: "digital",
  },
});
const buyer = { email: "Prueba@example.com", email_confirmed_at: "2026-12-27T00:00:00Z" };
const pilot = line(PILOT_DIGITAL_1000_SKU, 1000);

beforeEach(() => {
  vi.stubEnv("TIENDAPRO_PILOT_DIGITAL_1000_ENABLED", "1");
  vi.stubEnv("TIENDAPRO_PILOT_ALLOWED_EMAILS", "otra@example.com, prueba@example.com");
});
afterEach(() => vi.unstubAllEnvs());

describe("pilot digital 1000", () => {
  it("flag desactivado por defecto", () => {
    vi.stubEnv("TIENDAPRO_PILOT_DIGITAL_1000_ENABLED", "");
    expect(isPilotDigital1000Enabled()).toBe(false);
    expect(isPilotDigital1000Buyer(buyer)).toBe(false);
  });

  it("solo compra una cuenta autorizada y con email confirmado", () => {
    expect(isPilotDigital1000Buyer(buyer)).toBe(true);
    expect(isPilotDigital1000Buyer({ ...buyer, email: "ajena@example.com" })).toBe(false);
    expect(isPilotDigital1000Buyer({ ...buyer, email_confirmed_at: null })).toBe(false);
    expect(isPilotDigital1000Buyer(null)).toBe(false);
    vi.stubEnv("TIENDAPRO_PILOT_ALLOWED_EMAILS", "");
    expect(isPilotDigital1000Buyer(buyer)).toBe(false);
  });

  it("acepta una unidad al precio canónico y no afecta otros carritos", () => {
    expect(() => assertPilotDigital1000CheckoutAllowed([pilot], buyer)).not.toThrow();
    expect(() => assertPilotDigital1000CheckoutAllowed([line("OTRO", 10)], null)).not.toThrow();
  });

  it("rechaza cuenta ajena, mezcla, cantidad y precio alterado", () => {
    expect(cartContainsPilotDigital1000([line("OTRO", 10), pilot])).toBe(true);
    for (const [lines, user] of [
      [[pilot], { ...buyer, email: "ajena@example.com" }],
      [[line("OTRO", 10), pilot], buyer],
      [[line(PILOT_DIGITAL_1000_SKU, 1000, 2)], buyer],
      [[line(PILOT_DIGITAL_1000_SKU, 1)], buyer],
    ] as const) {
      expect(() => assertPilotDigital1000CheckoutAllowed([...lines], user)).toThrow(/cuenta autorizada/i);
    }
  });
});
