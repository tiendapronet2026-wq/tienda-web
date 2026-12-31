export const DERECHOS = { pendiente: "Pendiente", acreditado: "Acreditado", propio: "Contenido propio", rechazado: "No se puede vender" } as const;
export type Derechos = keyof typeof DERECHOS;
export const COLECCIONES = {
  original: "Bóveda de originales", comercial: "Biblioteca comercial", institucional: "Recursos institucionales",
  documentacion: "Documentación", formacion: "Formación interna", respaldo: "Copias de seguridad",
} as const;
export const RESPALDOS = { sin_copia: "Sin copia", con_copia: "Con copia", copia_verificada: "Copia verificada" } as const;

/** Códigos que comparten huella o dirección de origen con otro. Solo avisa: nada se borra. */
export function posiblesDuplicados(filas: { sku: string; sha256: string | null; source_url: string | null }[]): Set<string> {
  const grupos = new Map<string, string[]>();
  for (const f of filas) {
    for (const clave of [f.sha256 && `h:${f.sha256}`, f.source_url && `u:${f.source_url}`]) {
      if (clave) grupos.set(clave, [...(grupos.get(clave) ?? []), f.sku]);
    }
  }
  return new Set([...grupos.values()].filter((g) => g.length > 1).flat());
}

export function tamano(bytes: number | null): string {
  if (bytes == null) return "";
  const i = bytes < 1024 ? 0 : Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toLocaleString("es-AR", { maximumFractionDigits: 1 })} ${["B", "KB", "MB", "GB"][i]}`;
}

export const sePuedeVender = (d: string) => d === "acreditado" || d === "propio";

export const ESTADOS = {
  registrado: "Registrado", localizado: "Localizado", accesible: "Accesible", almacenado: "Almacenado",
  respaldado: "Respaldado", verificado: "Respaldo verificado", autorizado: "Autorizado para vender",
} as const;
export type Estado = keyof typeof ESTADOS;

/** Cada estado sale de un dato guardado; nada se deduce de un enlace sin comprobar. */
export function estados(m: { location: string | null; source_url: string | null; access_status: string; size_bytes: number | null; backup_status: string; rights_status: string }): Estado[] {
  const tiene: Record<Estado, boolean> = {
    registrado: true,
    localizado: !!(m.location || m.source_url),
    accesible: m.access_status === "accesible",
    // Un archivo propio tiene tamaño medido; una carpeta ajena enlazada no cuenta.
    almacenado: m.size_bytes != null && !/tercero/i.test(m.location ?? ""),
    respaldado: m.backup_status !== "sin_copia",
    verificado: m.backup_status === "copia_verificada",
    autorizado: sePuedeVender(m.rights_status),
  };
  return (Object.keys(ESTADOS) as Estado[]).filter((e) => tiene[e]);
}

/** Qué puede ver hoy un comprador de este material. */
export function publicacion(ficha: { is_active: boolean; catalog_visible: boolean | null } | null): string {
  if (!ficha) return "Sin ficha";
  return ficha.is_active && ficha.catalog_visible !== false ? "Publicado en la tienda" : "Ficha sin publicar";
}

export const ACCESOS: Record<string, string> = { accesible: "Se puede abrir", no_accesible: "No se pudo abrir", sin_revisar: "Sin revisar" };

export type FilaInventario = {
  sku: string; title?: string; category?: string; source_url?: string; access_status?: string; price_ars?: number; priority?: string; notes?: string; pack_skus?: string[];
  collection?: string; location?: string; format?: string; size_bytes?: number; sha256?: string; version?: string; file_date?: string; provenance?: string; backup_status?: string;
};

/** Encabezado de la planilla de auditoría → columna. La licencia no se importa: se acredita a mano y con evidencia. */
const COLUMNAS: Record<string, keyof FilaInventario> = {
  sku: "sku", sku_origen: "sku", product_sku: "sku", title_draft: "title", category_name: "category", source_url_private: "source_url",
  access_status: "access_status", price_ars: "price_ars", priority: "priority", review_notes: "notes", pack_sku: "pack_skus",
  collection: "collection", location: "location", format: "format", size_bytes: "size_bytes", sha256: "sha256", version: "version",
  file_date: "file_date", provenance: "provenance", backup_status: "backup_status",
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
      } else if (k === "size_bytes") {
        if (!/^\d{1,15}$/.test(v)) return { error: `El tamaño de ${sku} va en bytes, sin puntos.` };
        fila.size_bytes = Number(v);
      } else if (k === "sha256" && !/^[0-9a-f]{64}$/.test(v)) return { error: `La huella de ${sku} no es válida.` };
      else if (k === "file_date" && !(/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)))) return { error: `La fecha de ${sku} va como AAAA-MM-DD.` };
      else if (k === "collection" && !Object.hasOwn(COLECCIONES, v)) return { error: `La colección de ${sku} no existe.` };
      else if (k === "backup_status" && !Object.hasOwn(RESPALDOS, v)) return { error: `El estado de respaldo de ${sku} no existe.` };
      else fila[k] = v.slice(0, 1000);
    }
    filas.set(sku, fila);
  }
  return { filas: [...filas.values()] };
}
