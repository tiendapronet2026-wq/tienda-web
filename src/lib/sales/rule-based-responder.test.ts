import { describe, expect, it } from "vitest";
import { productoNombrado } from "./catalogo";
import { RuleBasedResponder } from "./rule-based-responder";

describe("RuleBasedResponder", () => {
  const bot = new RuleBasedResponder();
  const kit = { id: "1", name: "Kit Vendé con números claros", priceFormatted: "$ 9.000", url: "https://www.tiendapro.net/productos/kit" };
  const otro = { id: "2", name: "Juegos imprimibles para chicos", priceFormatted: "$ 3.000", url: null };
  const vacio = { productos: [], categorias: ["Cursos digitales"], elegido: null, consecutiveFallbacks: 0 };
  const lleno = { ...vacio, productos: [kit, otro] };

  it("sin productos autorizados no ofrece precios ni nombra ninguno", () => {
    const texto = bot.reply(bot.classifyIntent("Hola"), vacio);
    expect(texto).toMatch(/preparando el catálogo/);
    expect(texto).toContain("Cursos digitales");
    expect(texto).not.toMatch(/\$|Pack \+150/);
  });

  it("querer comprar sin enlace pasa a una persona", () => {
    expect(bot.shouldOfferHandoff("COMPRAR", 0, vacio)).toBe(true);
    expect(bot.reply("COMPRAR", vacio)).toMatch(/persona/i);
  });

  it("lista solo el catálogo recibido y responde por el producto nombrado", () => {
    expect(bot.reply("CATALOGO", lleno)).toContain("Juegos imprimibles");
    const elegido = productoNombrado("cuanto sale el kit de numeros claros?", lleno.productos);
    expect(elegido).toBe(kit);
    expect(bot.reply("PRECIO", { ...lleno, elegido })).toContain(kit.url);
    expect(productoNombrado("hola", lleno.productos)).toBeNull();
  });

  it("el saludo no tapa la consulta de precio", () => {
    expect(bot.classifyIntent("Hola, ¿cuánto sale?")).toBe("PRECIO");
  });

  it("no acredita pagos por mensaje ni por captura", () => {
    expect(bot.reply("YA_PAGUE", lleno)).toMatch(/Mercado Pago confirme/);
    expect(bot.reply("COMPROBANTE", lleno)).toMatch(/no se activa con una captura/);
  });

  it("pide una persona o no se entiende dos veces", () => {
    expect(bot.classifyIntent("quiero hablar con una persona")).toBe("HUMANO");
    expect(bot.reply("FALLBACK", { ...vacio, consecutiveFallbacks: 2 })).toMatch(/persona/i);
  });
});
