"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { CrmResultado } from "@/app/admin/actions/crm";
import { requireAdmin } from "@/lib/auth/session";
import { COLECCIONES, DERECHOS, leerPlanilla, RESPALDOS, sePuedeVender, type FilaInventario } from "@/lib/digital/inventario";
import { uniqueSlug } from "@/lib/slug";
import { createClient } from "@/lib/supabase/server";

const texto = (f: FormData, campo: string, max: number) => String(f.get(campo) ?? "").trim().slice(0, max);
const GENERICO = "No se pudo guardar. Probá de nuevo.";

export async function importarInventario(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const r = leerPlanilla(texto(form, "planilla", 1_000_000));
  if ("error" in r) return { error: r.error };
  if (!r.filas.length) return { error: "La hoja no tiene filas." };
  const db = await createClient();
  const existentes = await db.from("digital_inventory").select("sku, title, category, source_url, access_status, price_ars, priority, notes, pack_skus, collection, location, format, size_bytes, sha256, version, file_date, provenance, backup_status").in("sku", r.filas.map((f) => f.sku));
  if (existentes.error) return { error: GENERICO };
  const previas = new Map((existentes.data as FilaInventario[]).map((x) => [x.sku, x]));
  const base = { title: "", category: "Sin clasificar", source_url: null, access_status: "sin_revisar", price_ars: null, priority: "normal", notes: null, pack_skus: [],
    collection: "comercial", location: null, format: null, size_bytes: null, sha256: null, version: null, file_date: null, provenance: null, backup_status: "sin_copia" };
  const { error } = await db.from("digital_inventory").upsert(r.filas.map((f) => ({ ...base, ...previas.get(f.sku), ...f })), { onConflict: "sku" });
  if (error) return { error: GENERICO };
  revalidatePath("/admin/inventario");
  return { ok: `${r.filas.length} filas guardadas, ${r.filas.length - previas.size} nuevas.` };
}

export async function guardarMaterial(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const derechos = texto(form, "rights_status", 20);
  const evidencia = texto(form, "rights_evidence", 2000);
  const precio = texto(form, "price_ars", 20);
  if (!Object.hasOwn(DERECHOS, derechos)) return { error: "Elegí el estado de los derechos." };
  if (sePuedeVender(derechos) && evidencia.length < 10) return { error: "Escribí dónde está la licencia o por qué el contenido es propio." };
  if (precio && !(Number(precio) > 0)) return { error: "El precio tiene que ser mayor a cero." };
  const { data, error } = await (await createClient()).from("digital_inventory")
    .update({ rights_status: derechos, rights_evidence: evidencia || null, price_ars: precio ? Number(precio) : null })
    .eq("id", texto(form, "id", 40)).select("id");
  if (error || !data?.length) return { error: GENERICO };
  revalidatePath("/admin/inventario");
  return { ok: "Guardado." };
}

/** Dónde está el archivo, a qué colección pertenece y si tiene copia. */
export async function guardarUbicacion(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const coleccion = texto(form, "collection", 20);
  const respaldo = texto(form, "backup_status", 20);
  if (!Object.hasOwn(COLECCIONES, coleccion) || !Object.hasOwn(RESPALDOS, respaldo)) return { error: "Elegí la colección y el estado del respaldo." };
  const { data, error } = await (await createClient()).from("digital_inventory")
    .update({ collection: coleccion, backup_status: respaldo, location: texto(form, "location", 500) || null, provenance: texto(form, "provenance", 500) || null, version: texto(form, "version", 40) || null })
    .eq("id", texto(form, "id", 40)).select("id");
  if (error || !data?.length) return { error: GENERICO };
  revalidatePath("/admin/inventario");
  return { ok: "Guardado." };
}

/** Crea la ficha pausada. Publicarla y cargar el archivo son pasos aparte. */
export async function crearFicha(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const db = await createClient();
  const { data: m } = await db.from("digital_inventory").select("id, sku, title, category, rights_status, price_ars, product_id").eq("id", texto(form, "id", 40)).maybeSingle();
  if (!m) return { error: GENERICO };
  if (!sePuedeVender(m.rights_status)) return { error: "Primero hay que acreditar los derechos." };
  if (!m.price_ars) return { error: "Falta el precio." };
  if (m.product_id) return { error: "Ya tiene una ficha." };

  const nombre = m.title || m.sku;
  const slug = await uniqueSlug(nombre, async (s) => Boolean((await db.from("products").select("id").eq("slug", s).maybeSingle()).data));
  let { data: categoria } = await db.from("categories").select("id").eq("name", m.category).limit(1).maybeSingle();
  if (!categoria) {
    const catSlug = await uniqueSlug(m.category, async (s) => Boolean((await db.from("categories").select("id").eq("slug", s).maybeSingle()).data));
    categoria = (await db.from("categories").insert({ name: m.category, slug: catSlug, is_active: false }).select("id").single()).data;
  }
  const { data: producto, error } = await db.from("products")
    .insert({ name: nombre, slug, sku: m.sku, price: m.price_ars, category_id: categoria?.id ?? null, stock: 0, track_stock: false, is_active: false, is_featured: false, fulfillment_type: "digital" })
    .select("id").single();
  if (error || !producto) return { error: error?.code === "23505" ? "Ya existe un producto con ese código." : GENERICO };
  const vinculo = await db.from("digital_inventory").update({ product_id: producto.id }).eq("id", m.id).select("id");
  if (vinculo.error || !vinculo.data.length) return { error: "La ficha se creó pausada, pero no quedó vinculada. Revisala en Productos." };
  redirect(`/admin/productos/${producto.id}`);
}
