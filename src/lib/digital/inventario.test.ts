import { describe, expect, it } from "vitest";
import { estados, leerPlanilla, posiblesDuplicados, sePuedeVender, tamano } from "./inventario";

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
  it("lee ubicación y huella, y rechaza valores que la base no admite", () => {
    const h = "a".repeat(64);
    expect(leerPlanilla(`sku\tcollection\tsize_bytes\tsha256\nA-1\toriginal\t2048\t${h}`)).toEqual({
      filas: [{ sku: "A-1", collection: "original", size_bytes: 2048, sha256: h }],
    });
    for (const [c, v] of [["collection", "otra"], ["size_bytes", "2 MB"], ["sha256", "abc"], ["backup_status", "si"], ["file_date", "31/12/2026"]]) {
      expect(leerPlanilla(`sku\t${c}\nA-1\t${v}`)).toHaveProperty("error");
    }
  });
  it("marca posibles duplicados sin mezclar lo vacío", () => {
    const f = (sku: string, source_url: string | null) => ({ sku, sha256: null, source_url });
    expect([...posiblesDuplicados([f("a", "https://x"), f("b", "https://x"), f("c", null), f("d", null)])]).toEqual(["a", "b"]);
    expect(tamano(2236267)).toBe("2,1 MB");
  });
  it("solo se vende lo acreditado o propio", () => expect(["pendiente", "rechazado", "acreditado", "propio", ""].map(sePuedeVender)).toEqual([false, false, true, true, false]));
});

describe("estados", () => {
  const base = { location: "Drive (tercero)", source_url: null, access_status: "accesible", size_bytes: null, backup_status: "sin_copia", rights_status: "pendiente" };
  it("una carpeta ajena enlazada no está almacenada ni autorizada", () => {
    expect(estados(base)).toEqual(["registrado", "localizado", "accesible"]);
  });
  it("un archivo propio con copia verificada tiene todos los estados", () => {
    expect(estados({ ...base, location: "Supabase", size_bytes: 10, backup_status: "copia_verificada", rights_status: "propio" })).toHaveLength(7);
  });
});
