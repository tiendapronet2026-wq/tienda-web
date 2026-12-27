import { describe, expect, it } from "vitest";
import { leerPlanilla, sePuedeVender } from "./inventario";

describe("inventario digital", () => {
  it("lee la hoja de productos y nunca importa la licencia", () => {
    expect(leerPlanilla("sku\ttitle_draft\tcategory_name\tprice_ars\tlicense_status\r\nA-1\tCurso\tMúsica\t\tacreditado\r\n")).toEqual({
      filas: [{ sku: "A-1", title: "Curso", category: "Música" }],
    });
  });
  it("junta los packs de un mismo código", () => {
    expect(leerPlanilla("pack_sku\tproduct_sku\nP1\tA-1\nP2\tA-1")).toEqual({ filas: [{ sku: "A-1", pack_skus: ["P1", "P2"] }] });
  });
  it("rechaza encabezados, enlaces y precios inválidos", () => {
    for (const t of ["", "nombre\tprecio\nx\t1", "sku\tprice_ars\nA-1\t-5", "sku\tsource_url_private\nA-1\tjavascript:x", "sku\ttitle_draft\n\tx"]) {
      expect(leerPlanilla(t)).toHaveProperty("error");
    }
  });
  it("solo se vende lo acreditado o propio", () => expect(["pendiente", "rechazado", "acreditado", "propio", ""].map(sePuedeVender)).toEqual([false, false, true, true, false]));
});
