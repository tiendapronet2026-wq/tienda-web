import { afterEach, describe, expect, it, vi } from "vitest";
import { rutaOcultaPorProximamente, sitioPublicoAbierto } from "@/lib/site/modo-publico";

afterEach(() => vi.unstubAllEnvs());

describe("tienda en modo próximamente", () => {
  it("queda cerrada si no hay configuración o el valor es otro", () => {
    vi.stubEnv("TIENDAPRO_SITIO_PUBLICO", "");
    expect(sitioPublicoAbierto()).toBe(false);
    vi.stubEnv("TIENDAPRO_SITIO_PUBLICO", "1");
    expect(sitioPublicoAbierto()).toBe(false);
  });

  it("oculta catálogo, ofertas y muestras, pero no el acceso ni la prueba autorizada", () => {
    vi.stubEnv("TIENDAPRO_SITIO_PUBLICO", "");
    for (const ruta of ["/productos", "/productos/x", "/oferta/pack-150", "/demos", "/servicios/web", "/modulos", "/cotizacion"]) {
      expect(rutaOcultaPorProximamente(ruta), ruta).toBe(true);
    }
    for (const ruta of ["/", "/privacidad", "/login", "/registro", "/admin/productos", "/control", "/app/modulos", "/piloto/digital-1000", "/carrito", "/checkout", "/mis-compras", "/api/webhooks/mercadopago/orders", "/productos-x"]) {
      expect(rutaOcultaPorProximamente(ruta), ruta).toBe(false);
    }
  });

  it("vuelve a mostrar todo al abrir la tienda", () => {
    vi.stubEnv("TIENDAPRO_SITIO_PUBLICO", "abierto");
    expect(rutaOcultaPorProximamente("/productos")).toBe(false);
  });
});
