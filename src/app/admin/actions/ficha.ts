"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { CrmResultado } from "@/app/admin/actions/crm";
import { requireAdmin } from "@/lib/auth/session";
import { DERECHOS, sePuedeVender } from "@/lib/digital/inventario";
import { BUCKET_ENTREGAS } from "@/lib/digital/access";
import { archivosDeCarpeta, credencialDrive, datosDrive, descargable } from "@/lib/digital/drive";
import { avisarAlEquipo } from "@/lib/productos/circuito";
import {
  COMERCIO, MAX_ARCHIVO, MAX_IMAGEN, MEDIOS, TIPOS, deCampoFecha, entregaDe, faltantes, idDeDrive, leerCsv, nombreSeguro, opcion,
  type Medio, type Tipo,
} from "@/lib/productos/ficha";
import { uniqueSlug } from "@/lib/slug";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/types/database";

const BUCKET_IMAGENES = "product-images";
const GENERICO = "No se pudo guardar. Probá de nuevo.";
const texto = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const marcado = (f: FormData, k: string) => f.get(k) === "on";
const numero = (f: FormData, k: string): number | null => {
  const v = texto(f, k, 30).replace(",", ".");
  return v === "" ? null : Number(v);
};
const invalido = (n: number | null) => n != null && !(n >= 0);
const skuAutomatico = () => `TP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

function refrescar(id?: string) {
  revalidatePath("/admin/productos");
  if (id) revalidatePath(`/admin/productos/${id}`);
  revalidatePath("/productos");
  revalidatePath("/", "layout");
}

async function leer(id: string) {
  const db = await createClient();
  const { data } = await db.from("products").select("*").eq("id", id).maybeSingle<Product>();
  return { db, p: data };
}

async function nuevoSlug(db: Awaited<ReturnType<typeof createClient>>, nombre: string) {
  return uniqueSlug(nombre, async (s) => Boolean((await db.from("products").select("id").eq("slug", s).maybeSingle()).data));
}

export async function crearProducto(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const nombre = texto(form, "name", 160);
  const tipo = texto(form, "product_type", 10) as Tipo;
  const precio = numero(form, "price") ?? 0;
  if (!nombre) return { error: "Escribí el nombre." };
  if (!Object.hasOwn(TIPOS, tipo)) return { error: "Elegí el tipo de producto." };
  if (!(precio >= 0)) return { error: "El precio no es válido." };

  const db = await createClient();
  const entrega = entregaDe(tipo, true);
  const { data, error } = await db.from("products")
    .insert({
      name: nombre, slug: await nuevoSlug(db, nombre), sku: texto(form, "sku", 60) || skuAutomatico(), price: precio,
      category_id: texto(form, "category_id", 40) || null, short_description: texto(form, "short_description", 300) || null,
      product_type: tipo, fulfillment_type: entrega, status: "borrador", is_active: false, stock: 0,
      track_stock: entrega === "physical",
    })
    .select("id").single();
  if (error || !data) return { error: error?.code === "23505" ? "Ese SKU ya está en uso." : GENERICO };
  await avisarAlEquipo(db, data.id, "producto_creado");
  refrescar();
  redirect(`/admin/productos/${data.id}?tab=${entrega === "digital" ? "archivos" : "imagenes"}`);
}

export async function guardarGeneral(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  const nombre = texto(form, "name", 160);
  const tipo = texto(form, "product_type", 10) as Tipo;
  if (!nombre || !Object.hasOwn(TIPOS, tipo)) return { error: "El nombre y el tipo son obligatorios." };
  const incluye = tipo === "pack" ? marcado(form, "includes_files") : true;
  const { error } = await db.from("products").update({
    name: nombre,
    sku: texto(form, "sku", 60) || p.sku || skuAutomatico(),
    category_id: texto(form, "category_id", 40) || null,
    subcategory: texto(form, "subcategory", 80) || null,
    brand: texto(form, "brand", 80) || null,
    tags: [...new Set(texto(form, "tags", 500).split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20),
    short_description: texto(form, "short_description", 300) || null,
    description: texto(form, "description", 8000) || null,
    product_type: tipo,
    fulfillment_type: entregaDe(tipo, incluye),
    attributes: { ...p.attributes, includes_files: incluye, pack_items: texto(form, "pack_items", 2000) },
  }).eq("id", p.id);
  if (error) return { error: error.code === "23505" ? "Ese SKU ya está en uso." : GENERICO };
  refrescar(p.id);
  return { ok: "Guardado." };
}

export async function guardarPrecios(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  const [precio, anterior, costo, promo, impuesto] = ["price", "compare_at_price", "cost_price", "promo_price", "tax_rate"].map((k) => numero(form, k));
  if ([precio, anterior, costo, promo, impuesto].some(invalido) || precio == null) return { error: "Revisá los importes." };
  if (promo != null && !(promo > 0 && promo < precio)) return { error: "El precio promocional tiene que ser menor que el de venta." };
  const desde = deCampoFecha(texto(form, "promo_starts_at", 20));
  const hasta = deCampoFecha(texto(form, "promo_ends_at", 20));
  if (desde && hasta && new Date(hasta) <= new Date(desde)) return { error: "La promoción termina antes de empezar." };
  if (p.status === "publicado" && !(precio > 0)) return { error: "Un producto publicado necesita un precio." };

  const { error } = await db.from("products").update({
    compare_at_price: anterior, cost_price: costo, promo_price: promo, promo_starts_at: desde, promo_ends_at: hasta,
    attributes: { ...p.attributes, tax_rate: impuesto },
  }).eq("id", p.id);
  if (error) return { error: GENERICO };

  // El precio de venta solo cambia por la adopción auditada, que deja historial.
  if (precio !== Number(p.price)) {
    const r = await db.rpc("adopt_product_pricing", {
      p_product_id: p.id, p_adopted_price: precio, p_reason: "Ficha de producto", p_idempotency_key: crypto.randomUUID(),
    });
    if (r.error) return { error: "Se guardó la promoción, pero no el precio de venta. Probá en la pestaña Costos." };
  }
  refrescar(p.id);
  return { ok: "Precios guardados." };
}

export async function guardarFisico(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  const controla = marcado(form, "track_stock");
  const minimo = numero(form, "low_stock_threshold") ?? 5;
  if (!(minimo >= 0)) return { error: "Revisá el stock mínimo." };
  const campos = ["variants", "colors", "sizes", "materials", "weight_g", "dimensions", "shipping_notes"];
  const { error } = await db.from("products").update({
    track_stock: controla,
    low_stock_threshold: Math.round(minimo),
    attributes: {
      ...p.attributes,
      ...Object.fromEntries(campos.map((c) => [c, texto(form, c, 500)])),
      made_to_order: marcado(form, "made_to_order"), pickup: marcado(form, "pickup"), shipping: marcado(form, "shipping"),
    },
  }).eq("id", p.id);
  if (error) return { error: GENERICO };
  refrescar(p.id);
  return { ok: "Guardado." };
}

export async function guardarVenta(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  const commerce = Object.fromEntries(Object.keys(COMERCIO).map((k) => [k, marcado(form, k)]));
  const { error } = await db.from("products").update({
    commerce,
    is_featured: marcado(form, "is_featured"),
    ...(p.status === "publicado" ? { catalog_visible: opcion(commerce, "show_store") } : {}),
  }).eq("id", p.id);
  if (error) return { error: GENERICO };
  refrescar(p.id);
  return { ok: "Guardado." };
}

// ---- Derechos, estados y operaciones ----

export async function guardarDerechos(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  const derechos = texto(form, "rights_status", 20);
  const evidencia = texto(form, "rights_evidence", 2000);
  if (!Object.hasOwn(DERECHOS, derechos)) return { error: "Elegí el estado de los derechos." };
  if (sePuedeVender(derechos) && evidencia.length < 10) return { error: "Escribí dónde está la licencia o por qué el contenido es propio." };
  const cambio = { rights_status: derechos, rights_evidence: evidencia || null };

  const actual = await db.from("digital_inventory").select("id").eq("product_id", p.id).maybeSingle();
  let guardado = actual.data
    ? await db.from("digital_inventory").update(cambio).eq("id", actual.data.id)
    : await db.from("digital_inventory").insert({ ...cambio, sku: p.sku && p.sku.length >= 2 ? p.sku : skuAutomatico(), title: p.name, category: "Productos", product_id: p.id });
  if (guardado.error?.code === "23505") {
    // Ya existía el material en el inventario con el mismo código: se vincula.
    guardado = await db.from("digital_inventory").update({ ...cambio, product_id: p.id }).eq("sku", p.sku!).is("product_id", null);
  }
  if (guardado.error) return { error: GENERICO };

  if (sePuedeVender(derechos)) {
    const r = await createAdminClient().from("digital_delivery_resources").update({ active: true }).eq("product_id", p.id).is("removed_at", null);
    if (r.error) return { error: "Se guardaron los derechos, pero no se pudieron activar los archivos." };
  } else {
    await createAdminClient().from("digital_delivery_resources").update({ active: false }).eq("product_id", p.id);
    if (p.fulfillment_type === "digital" && p.status !== "archivado") {
      await db.from("products").update({ is_active: false, status: p.status === "publicado" ? "pausado" : "borrador" }).eq("id", p.id);
    }
  }
  refrescar(p.id);
  return { ok: "Derechos guardados." };
}

export async function cambiarEstado(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  const accion = texto(form, "accion", 20);
  const cambios: Record<string, { status: string; is_active: boolean; catalog_visible?: boolean }> = {
    revision: { status: "revision", is_active: false },
    autorizar: { status: "autorizado", is_active: false },
    publicar: { status: "publicado", is_active: true, catalog_visible: opcion(p.commerce, "show_store") },
    pausar: { status: "pausado", is_active: false },
    archivar: { status: "archivado", is_active: false, catalog_visible: false },
    restaurar: { status: "borrador", is_active: false },
  };
  const cambio = cambios[accion];
  if (!cambio) return { error: GENERICO };

  if (accion === "publicar" || accion === "autorizar") {
    const [archivos, inventario] = await Promise.all([
      createAdminClient().from("digital_delivery_resources").select("active, external_resource_id").eq("product_id", p.id).is("removed_at", null),
      db.from("digital_inventory").select("rights_status").eq("product_id", p.id).maybeSingle(),
    ]);
    const f = faltantes({
      ...p,
      archivosCargados: archivos.data?.length ?? 0,
      archivosActivos: archivos.data?.filter((r) => r.active).length ?? 0,
      derechosOk: sePuedeVender(inventario.data?.rights_status ?? ""),
    });
    if (!credencialDrive() && archivos.data?.some((r) => r.active && r.external_resource_id?.startsWith("file:"))) {
      f.push("conectar Google Drive para entregar sus archivos");
    }
    if (f.length) return { error: `Falta ${f.join(", ")}.` };
  }
  const { error } = await db.from("products").update(cambio).eq("id", p.id);
  if (error) return { error: GENERICO };
  if (accion === "publicar") await avisarAlEquipo(db, p.id, "publicado");
  if (accion === "revision") await avisarAlEquipo(db, p.id, "enviado_a_revision");
  refrescar(p.id);
  return { ok: "Listo." };
}

export async function duplicarProducto(form: FormData) {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return;
  const nombre = `${p.name} (copia)`.slice(0, 160);
  const { data } = await db.from("products").insert({
    name: nombre, slug: await nuevoSlug(db, nombre), sku: skuAutomatico(), price: p.price, category_id: p.category_id,
    description: p.description, short_description: p.short_description, image_url: p.image_url, cost_price: p.cost_price,
    brand: p.brand, subcategory: p.subcategory, tags: p.tags, product_type: p.product_type, fulfillment_type: p.fulfillment_type,
    commerce: p.commerce, attributes: p.attributes, track_stock: p.track_stock, stock: 0, is_active: false, status: "borrador",
  }).select("id").single();
  if (!data) return;
  await avisarAlEquipo(db, data.id, "producto_creado", { copia_de: p.id });
  refrescar();
  redirect(`/admin/productos/${data.id}`);
}

export async function pedirPropuesta(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const { db, p } = await leer(texto(form, "id", 40));
  if (!p) return { error: GENERICO };
  await avisarAlEquipo(db, p.id, "propuesta_promocion", { pedido: texto(form, "pedido", 500) });
  return { ok: "Pedido anotado para el equipo." };
}

// ---- Archivos e imágenes: el navegador sube directo al depósito con un permiso de un solo uso ----

export type Destino = "archivo" | "portada" | "banner" | Medio;

export async function prepararSubida(productId: string | null, destino: Destino, nombre: string, peso: number) {
  await requireAdmin();
  const archivo = destino === "archivo";
  const tope = archivo ? MAX_ARCHIVO : MAX_IMAGEN;
  if (!(peso > 0)) return { error: "El archivo está vacío." };
  if (peso > tope) return { error: `${nombre} pesa demasiado. El máximo es ${tope / 1024 / 1024} MB por archivo.` };
  const seguro = nombreSeguro(nombre);
  if (!archivo && !/\.(jpe?g|png|webp|gif)$/i.test(seguro) && !(destino === "muestra" && /\.pdf$/i.test(seguro))) {
    return { error: "Usá una imagen JPG, PNG, WEBP o GIF (las muestras también pueden ser PDF)." };
  }
  if (destino !== "banner" && !/^[0-9a-f-]{36}$/i.test(productId ?? "")) return { error: GENERICO };
  const bucket = archivo ? BUCKET_ENTREGAS : BUCKET_IMAGENES;
  const carpeta = destino === "banner" ? "banners" : `productos/${productId}`;
  const path = `${carpeta}/${crypto.randomUUID().slice(0, 8)}/${seguro}`;
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) return { error: "No se pudo preparar la subida." };
  return { path, url: data.signedUrl };
}

/** El depósito confirma que el objeto existe y cuánto pesa: no se confía en el navegador. */
async function objetoSubido(bucket: string, path: string) {
  const corte = path.lastIndexOf("/");
  const nombre = path.slice(corte + 1);
  const { data } = await createAdminClient().storage.from(bucket).list(path.slice(0, corte), { search: nombre });
  const objeto = data?.find((o) => o.name === nombre);
  return objeto ? { peso: Number(objeto.metadata?.size ?? 0), mime: String(objeto.metadata?.mimetype ?? "") } : null;
}

async function agregarRecurso(productId: string, r: { provider: string; external_resource_id: string; file_name: string; size_bytes?: number | null; mime_type?: string | null; sha256?: string | null }) {
  const admin = createAdminClient();
  const [previos, derechos] = await Promise.all([
    admin.from("digital_delivery_resources").select("id, file_name, version").eq("product_id", productId),
    admin.from("digital_inventory").select("id, rights_status").eq("product_id", productId).maybeSingle(),
  ]);
  if (previos.error) return GENERICO;
  const mismos = previos.data.filter((x) => x.file_name === r.file_name);
  const version = Math.max(0, ...mismos.map((x) => x.version)) + 1;
  const { error } = await admin.from("digital_delivery_resources").insert({
    ...r,
    product_id: productId,
    label: version > 1 ? `${r.file_name} (v${version})` : r.file_name,
    version,
    inventory_id: derechos.data?.id ?? null,
    active: sePuedeVender(derechos.data?.rights_status ?? ""),
  });
  if (error) return error.code === "23505" ? "Ese archivo ya está en el producto." : GENERICO;
  if (mismos.length) {
    await admin.from("digital_delivery_resources").update({ active: false, removed_at: new Date().toISOString() }).in("id", mismos.map((x) => x.id));
  }
  return null;
}

export async function registrarSubida(productId: string, destino: Destino, path: string, sha256: string | null) {
  await requireAdmin();
  if (destino === "banner") {
    // En este caso productId es el identificador del banner.
    if (!path.startsWith("banners/") || !(await objetoSubido(BUCKET_IMAGENES, path))) return { error: GENERICO };
    const url = createAdminClient().storage.from(BUCKET_IMAGENES).getPublicUrl(path).data.publicUrl;
    const { error } = await (await createClient()).from("store_banners").update({ image_url: url }).eq("id", productId);
    if (error) return { error: GENERICO };
    revalidatePath("/admin/promociones");
    return { ok: "Subido." };
  }
  if (!path.startsWith(`productos/${productId}/`)) return { error: GENERICO };
  const { db, p } = await leer(productId);
  if (!p) return { error: GENERICO };
  const bucket = destino === "archivo" ? BUCKET_ENTREGAS : BUCKET_IMAGENES;
  const objeto = await objetoSubido(bucket, path);
  if (!objeto) return { error: "El archivo no llegó al depósito. Volvé a subirlo." };

  if (destino === "archivo") {
    const error = await agregarRecurso(p.id, {
      provider: "supabase_storage", external_resource_id: path, file_name: path.slice(path.lastIndexOf("/") + 1),
      size_bytes: objeto.peso, mime_type: objeto.mime, sha256: /^[0-9a-f]{64}$/.test(sha256 ?? "") ? sha256 : null,
    });
    if (error) return { error };
  } else {
    const url = createAdminClient().storage.from(bucket).getPublicUrl(path).data.publicUrl;
    const guardado = destino === "portada"
      ? await db.from("products").update({ image_url: url }).eq("id", p.id)
      : Object.hasOwn(MEDIOS, destino)
        ? await db.from("product_media").insert({ product_id: p.id, kind: destino, url, path, position: Math.floor(Date.now() / 1000) })
        : { error: true };
    if (guardado.error) return { error: GENERICO };
  }
  await avisarAlEquipo(db, p.id, destino === "archivo" ? "archivos_cargados" : "imagenes_cargadas", { destino });
  refrescar(p.id);
  return { ok: "Subido." };
}

/** Sin copiar: usa el mismo archivo del depósito que ya tiene otro producto. */
export async function vincularExistente(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const { data } = await createAdminClient().from("digital_delivery_resources")
    .select("provider, external_resource_id, label, file_name, size_bytes, mime_type, sha256")
    .eq("id", texto(form, "resource_id", 40)).maybeSingle();
  if (!data) return { error: "Elegí un archivo." };
  const { label, ...r } = data;
  const error = await agregarRecurso(id, { ...r, file_name: r.file_name ?? label });
  if (error) return { error };
  refrescar(id);
  return { ok: "Archivo agregado." };
}

/** Asocia sin copiar. Con Drive conectado lee nombre, peso, formato y huella; una carpeta entra archivo por archivo. */
export async function vincularDrive(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const enlaces = texto(form, "drive", 5000).split(/\s+/).filter(Boolean).map(idDeDrive);
  const nombre = texto(form, "label", 100);
  if (!enlaces.length || enlaces.some((e) => !e)) return { error: "Pegá enlaces de archivos o carpetas de Google Drive, uno por línea." };
  const conectado = credencialDrive();

  const archivos: { external_resource_id: string; file_name: string; size_bytes?: number | null; mime_type?: string | null; sha256?: string | null }[] = [];
  for (const enlace of enlaces as string[]) {
    const fileId = enlace.replace(/^file:/, "");
    if (!conectado) {
      if (!enlace.startsWith("file:")) return { error: "Sin Drive conectado se puede vincular archivo por archivo, no carpetas." };
      archivos.push({ external_resource_id: enlace, file_name: nombre || "Archivo en Drive" });
      continue;
    }
    try {
      const d = await datosDrive(fileId);
      const lista = d.mimeType === "application/vnd.google-apps.folder" ? await archivosDeCarpeta(fileId) : descargable(d) ? [d] : [];
      if (!lista.length) return { error: `«${d.name}» no tiene archivos descargables. Los documentos de Google se suben como PDF.` };
      archivos.push(...lista.map((a) => ({
        external_resource_id: `file:${a.id}`,
        file_name: lista.length === 1 && enlaces.length === 1 && nombre ? nombre : a.name,
        size_bytes: a.size, mime_type: a.mimeType, sha256: a.sha256,
      })));
    } catch {
      return { error: `No pude abrir ese enlace. Compartilo en Drive como lector con ${conectado.client_email}.` };
    }
  }

  const errores: string[] = [];
  let ok = 0;
  for (const a of archivos) {
    const error = await agregarRecurso(id, { provider: "google_drive", ...a });
    if (error) errores.push(`${a.file_name}: ${error}`); else ok++;
  }
  if (ok) await avisarAlEquipo(await createClient(), id, "archivos_cargados", { destino: "drive", cantidad: ok });
  refrescar(id);
  if (!ok) return { error: errores[0] ?? GENERICO };
  const aviso = conectado ? "" : " Falta conectar Drive para poder entregarlo.";
  return { ok: `${ok === 1 ? "Archivo de Drive agregado." : `${ok} archivos de Drive agregados.`}${errores.length ? ` ${errores.length} no se pudieron agregar.` : ""}${aviso}` };
}

export async function quitarArchivo(form: FormData) {
  await requireAdmin();
  const id = texto(form, "id", 40);
  // Se quita de la ficha; el original queda guardado en el depósito.
  await createAdminClient().from("digital_delivery_resources")
    .update({ active: false, removed_at: new Date().toISOString() }).eq("id", texto(form, "resource_id", 40)).eq("product_id", id);
  refrescar(id);
}

export async function quitarImagen(form: FormData) {
  await requireAdmin();
  const id = texto(form, "id", 40);
  await (await createClient()).from("product_media").delete().eq("id", texto(form, "media_id", 40)).eq("product_id", id);
  refrescar(id);
}

// ---- Importar ----

export async function importarProductos(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const filas = leerCsv(texto(form, "planilla", 500_000));
  if (!filas.length || !("nombre" in filas[0])) return { error: "Pegá la planilla con su encabezado; la columna «nombre» es obligatoria." };
  if (filas.length > 200) return { error: "Importá hasta 200 productos por vez." };
  const db = await createClient();
  const { data: categorias } = await db.from("categories").select("id, name");
  const tipos = Object.entries(TIPOS);
  let nuevos = 0, omitidos = 0;
  for (const f of filas) {
    const precio = Number((f.precio || "0").replace(",", "."));
    if (!f.nombre || !(precio >= 0)) { omitidos++; continue; }
    const tipo = (tipos.find(([k, v]) => k === f.tipo || v.toLowerCase() === f.tipo?.toLowerCase())?.[0] ?? "digital") as Tipo;
    const sku = f.sku || skuAutomatico();
    if ((await db.from("products").select("id").eq("sku", sku).maybeSingle()).data) { omitidos++; continue; }
    const entrega = entregaDe(tipo, true);
    const { data, error } = await db.from("products").insert({
      name: f.nombre.slice(0, 160), slug: await nuevoSlug(db, f.nombre), sku, price: precio, product_type: tipo, fulfillment_type: entrega,
      category_id: categorias?.find((c) => c.name.toLowerCase() === f.categoria?.toLowerCase())?.id ?? null,
      brand: f.marca || null, tags: (f.etiquetas || "").split(/[|,]/).map((t) => t.trim()).filter(Boolean),
      short_description: f.descripcion_breve || null, description: f.descripcion || null,
      status: "borrador", is_active: false, stock: 0, track_stock: entrega === "physical",
    }).select("id").single();
    if (error || !data) { omitidos++; continue; }
    nuevos++;
    await avisarAlEquipo(db, data.id, "producto_creado", { origen: "importacion" });
  }
  refrescar();
  return { ok: `${nuevos} productos creados en borrador${omitidos ? `, ${omitidos} omitidos (repetidos o incompletos)` : ""}.` };
}
