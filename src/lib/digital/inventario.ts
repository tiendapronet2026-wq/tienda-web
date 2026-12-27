export const DERECHOS = { pendiente: "Pendiente", acreditado: "Acreditado", propio: "Contenido propio", rechazado: "No se puede vender" } as const;
export type Derechos = keyof typeof DERECHOS;
export const sePuedeVender = (d: string) => d === "acreditado" || d === "propio";

export type FilaInventario = {
  sku: string; title?: string; category?: string; source_url?: string; access_status?: string; price_ars?: number; priority?: string; notes?: string; pack_skus?: string[];
};

/** Encabezado de la planilla de auditoría → columna. La licencia no se importa: se acredita a mano y con evidencia. */
const COLUMNAS: Record<string, keyof FilaInventario> = {
  sku: "sku", sku_origen: "sku", product_sku: "sku", title_draft: "title", category_name: "category", source_url_private: "source_url",
  access_status: "access_status", price_ars: "price_ars", priority: "priority", review_notes: "notes", pack_sku: "pack_skus",
};
export const MAX_FILAS = 500;

/** Lee lo copiado desde Google Sheets (separado por tabulaciones, con su encabezado). */
export function leerPlanilla(texto: string): { filas: FilaInventario[] } | { error: string } {
  const lineas = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const claves = (lineas.shift() ?? "").split("\t").map((c) => COLUMNAS[c.trim().toLowerCase()]);
  if (!claves.includes("sku") || claves.filter(Boolean).length < 2) return { error: "Copiá la hoja con su encabezado: hace falta la columna sku y al menos otra conocida." };
  if (lineas.length > MAX_FILAS) return { error: `Se admiten hasta ${MAX_FILAS} filas por vez.` };
  const filas = new Map<string, FilaInventario>();
  for (const [i, linea] of lineas.entries()) {
    const celdas = linea.split("\t").map((c) => c.trim());
    const sku = celdas[claves.indexOf("sku")];
    if (!sku || !/^[\w-]{2,60}$/.test(sku)) return { error: `La fila ${i + 2} no tiene un código válido.` };
    const fila: FilaInventario = filas.get(sku) ?? { sku };
    for (const [j, k] of claves.entries()) {
      const v = celdas[j];
      if (!k || k === "sku" || !v) continue;
      if (k === "pack_skus") fila.pack_skus = [...new Set([...(fila.pack_skus ?? []), v])];
      else if (k === "price_ars") {
        const precio = Number(v);
        if (!(precio > 0)) return { error: `El precio de ${sku} no es válido.` };
        fila.price_ars = precio;
      } else if (k === "source_url") {
        if (!v.startsWith("https://")) return { error: `El enlace de ${sku} no es válido.` };
        fila.source_url = v;
      } else fila[k] = v.slice(0, 1000);
    }
    filas.set(sku, fila);
  }
  return { filas: [...filas.values()] };
}
