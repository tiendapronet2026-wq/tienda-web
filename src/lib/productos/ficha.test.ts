import { describe, expect, it } from "vitest";
import { aCampoFecha, aCsv, deCampoFecha, entregaDe, faltantes, idDeDrive, leerCsv, precioVigente } from "./ficha";

describe("ficha de producto", () => {
  it("aplica la promoción solo si rige y baja el precio", () => {
    const ahora = new Date("2027-01-10T12:00:00Z");
    expect(precioVigente({ price: 100, promo_price: 70 }, ahora)).toBe(70);
    expect(precioVigente({ price: 100, promo_price: 130 }, ahora)).toBe(100);
    expect(precioVigente({ price: 100, promo_price: 70, promo_starts_at: "2027-02-01T00:00:00Z" }, ahora)).toBe(100);
    expect(precioVigente({ price: 100, promo_price: 70, promo_ends_at: "2027-01-01T00:00:00Z" }, ahora)).toBe(100);
  });

  it("no deja publicar un digital sin derechos ni archivo", () => {
    const base = { name: "Kit", price: 10, short_description: "x", image_url: "u", fulfillment_type: "digital", archivosActivos: 0, archivosCargados: 0, derechosOk: false };
    expect(faltantes(base)).toHaveLength(2);
    expect(faltantes({ ...base, derechosOk: true, archivosActivos: 1, archivosCargados: 1 })).toEqual([]);
    expect(entregaDe("pack", false)).toBe("physical");
    expect(entregaDe("mixed", false)).toBe("digital");
  });

  it("lee lo que exporta y neutraliza fórmulas", () => {
    const csv = aCsv([{ nombre: '=SUMA(1) "a", b', precio: 10 }]);
    expect(leerCsv(csv)[0]).toMatchObject({ nombre: `'=SUMA(1) "a", b`, precio: "10" });
    expect(leerCsv("nombre;precio\nTaza;5")[0]).toEqual({ nombre: "Taza", precio: "5" });
  });

  it("entiende enlaces de Drive y la hora argentina", () => {
    expect(idDeDrive("https://drive.google.com/file/d/1AbCdEfGhIjK/view")).toBe("file:1AbCdEfGhIjK");
    expect(idDeDrive("https://drive.google.com/drive/folders/1AbCdEfGhIjK?usp=sharing")).toBe("1AbCdEfGhIjK");
    expect(idDeDrive("https://otro.example/x")).toBeNull();
    expect(aCampoFecha("2027-01-10T15:00:00Z")).toBe("2027-01-10T12:00");
    expect(new Date(deCampoFecha("2027-01-10T12:00")!).toISOString()).toBe("2027-01-10T15:00:00.000Z");
  });
});
