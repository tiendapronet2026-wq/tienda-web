import { describe, expect, it } from "vitest";
import { redactarComoLu, respuestaFiel, type Redactor } from "./lu";

const catalogo = {
  categorias: [],
  productos: [{ id: "1", name: "Kit", priceFormatted: "$ 14.900", url: "https://www.tiendapro.net/comprar/kit" }],
};

describe("Lu", () => {
  it("acepta precios y enlaces del catálogo y descarta los inventados", () => {
    expect(respuestaFiel("El Kit sale $14.900. Lo comprás en https://www.tiendapro.net/comprar/kit.", catalogo)).toBe(true);
    expect(respuestaFiel("Te lo dejo a $9.000", catalogo)).toBe(false);
    expect(respuestaFiel("Comprá en https://otro.example/kit", catalogo)).toBe(false);
    expect(respuestaFiel("Son 5000 pesos", catalogo)).toBe(false);
  });

  it("sin cuota o con error no devuelve nada, para que contesten las reglas", async () => {
    const sinCuota: Redactor = async () => ({ ok: false, motivo: "cuota" });
    const rota: Redactor = async () => { throw new Error("x"); };
    expect(await redactarComoLu(sinCuota, catalogo, [])).toBeNull();
    expect(await redactarComoLu(rota, catalogo, [])).toBeNull();
  });
});
