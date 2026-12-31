// Reglas de la ficha de producto. Puras: las usan la administración, la tienda y el servidor.

export const ESTADOS = {
  borrador: "Borrador",
  revision: "En revisión",
  autorizado: "Autorizado",
  publicado: "Publicado",
  pausado: "Pausado",
  archivado: "Archivado",
} as const;
export type Estado = keyof typeof ESTADOS;

export const TIPOS = { digital: "Digital", physical: "Físico", mixed: "Mixto", pack: "Pack o conjunto" } as const;
export type Tipo = keyof typeof TIPOS;

/** Opciones de venta. El valor es el que rige cuando la ficha todavía no lo guardó. */
export const COMERCIO = {
  show_store: ["Mostrar en la tienda online", true],
  allow_cart: ["Permitir agregar al carrito", true],
  allow_buy_now: ["Permitir compra directa", true],
  show_whatsapp: ["Mostrar botón de WhatsApp", true],
  allow_quote: ["Permitir pedir presupuesto", false],
  show_offer: ["Mostrar en ofertas", false],
  show_new: ["Mostrar como novedad", false],
  social_promo: ["Habilitar promoción en redes", false],
} as const;
export type Opcion = keyof typeof COMERCIO;

export const opcion = (commerce: Record<string, unknown> | null | undefined, clave: Opcion): boolean =>
  typeof commerce?.[clave] === "boolean" ? (commerce[clave] as boolean) : COMERCIO[clave][1];

/** Los tipos con archivos para descargar se entregan como digitales. */
export const entregaDe = (tipo: Tipo, incluyeArchivos: boolean): "digital" | "physical" =>
  tipo === "digital" || tipo === "mixed" || (tipo === "pack" && incluyeArchivos) ? "digital" : "physical";

/** Límite por archivo del plan gratuito de Supabase. */
export const MAX_ARCHIVO = 50 * 1024 * 1024;
export const MAX_IMAGEN = 10 * 1024 * 1024;

export const MEDIOS = {
  galeria: "Galería",
  promocional: "Imagen promocional",
  muestra: "Muestra gratuita",
  vista_previa: "Vista previa",
  redes: "Para redes sociales",
} as const;
export type Medio = keyof typeof MEDIOS;

type Promocionable = {
  price: number | string;
  promo_price?: number | string | null;
  promo_starts_at?: string | null;
  promo_ends_at?: string | null;
};

/** Igual que public.product_effective_price: la base es la que cobra. */
export function precioVigente(p: Promocionable, ahora = new Date()): number {
  const lista = Number(p.price);
  const promo = p.promo_price == null ? NaN : Number(p.promo_price);
  const vigente =
    promo < lista &&
    (!p.promo_starts_at || new Date(p.promo_starts_at) <= ahora) &&
    (!p.promo_ends_at || new Date(p.promo_ends_at) > ahora);
  return vigente ? promo : lista;
}

/** Lo que falta para publicar. Vacío = se puede. */
export function faltantes(p: {
  name: string;
  price: number | string;
  short_description?: string | null;
  description?: string | null;
  image_url?: string | null;
  fulfillment_type: string;
  archivosActivos: number;
  archivosCargados: number;
  derechosOk: boolean;
}): string[] {
  const f: string[] = [];
  if (!p.name.trim()) f.push("el nombre");
  if (!(Number(p.price) > 0)) f.push("un precio mayor a cero");
  if (!p.short_description?.trim() && !p.description?.trim()) f.push("una descripción");
  if (!p.image_url) f.push("la imagen de portada");
  if (p.fulfillment_type === "digital") {
    if (!p.derechosOk) f.push("acreditar el derecho de venta (pestaña Archivos)");
    if (!p.archivosCargados) f.push("al menos un archivo para entregar");
    else if (p.derechosOk && !p.archivosActivos) f.push("activar un archivo de entrega");
  }
  return f;
}

/** Fecha y hora de Argentina para un campo datetime-local, y su vuelta. */
export const aCampoFecha = (iso: string | null | undefined) =>
  iso ? new Date(new Date(iso).getTime() - 3 * 3600_000).toISOString().slice(0, 16) : "";
export const deCampoFecha = (valor: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor) ? `${valor}:00-03:00` : null);

export const nombreSeguro = (nombre: string) =>
  nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+/, "").slice(-100) || "archivo";

export const pesoLegible = (bytes: number | null | undefined) =>
  bytes == null ? "" : bytes < 1024 ** 2 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** Acepta el enlace de una carpeta o de un archivo de Drive, o su identificador. */
export function idDeDrive(valor: string): string | null {
  const v = valor.trim();
  const archivo = v.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]{10,})/);
  if (archivo) return `file:${archivo[1]}`;
  const carpeta = v.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,})/);
  if (carpeta) return carpeta[1];
  return /^[\w-]{10,}$/.test(v) ? v : null;
}

// ---- CSV ----

export const COLUMNAS = ["sku", "nombre", "tipo", "estado", "precio", "precio_promocional", "costo", "stock", "categoria", "marca", "etiquetas", "descripcion_breve", "descripcion"] as const;

export function aCsv(filas: Record<string, unknown>[]): string {
  const celda = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // una planilla no debe ejecutar fórmulas
    return `"${s.replaceAll('"', '""')}"`;
  };
  return [COLUMNAS.join(","), ...filas.map((f) => COLUMNAS.map((c) => celda(f[c])).join(","))].join("\r\n");
}

export function leerCsv(texto: string): Record<string, string>[] {
  const limpio = texto.replace(/^\uFEFF/, "");
  const cabecera = limpio.split(/\r?\n/)[0] ?? "";
  const sep = cabecera.includes("\t") ? "\t" : cabecera.split(";").length > cabecera.split(",").length ? ";" : ",";
  const filas: string[][] = [[""]];
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    const fila = filas[filas.length - 1];
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') fila[fila.length - 1] += limpio[++i];
      else if (c === '"') comillas = false;
      else fila[fila.length - 1] += c;
    } else if (c === '"' && !fila[fila.length - 1]) comillas = true;
    else if (c === sep) fila.push("");
    else if (c === "\n") filas.push([""]);
    else if (c !== "\r") fila[fila.length - 1] += c;
  }
  const [titulos, ...resto] = filas;
  const claves = titulos.map((t) => t.trim().toLowerCase());
  return resto
    .filter((f) => f.some((x) => x.trim()))
    .map((f) => Object.fromEntries(claves.map((k, i) => [k, (f[i] ?? "").trim()])));
}
