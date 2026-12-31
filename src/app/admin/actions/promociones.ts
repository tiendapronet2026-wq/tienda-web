"use server";

import { revalidatePath } from "next/cache";
import type { CrmResultado } from "@/app/admin/actions/crm";
import { requireAdmin } from "@/lib/auth/session";
import { deCampoFecha } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";

const texto = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function guardarBanner(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const title = texto(form, "title", 120);
  const link = texto(form, "link", 500);
  const desde = deCampoFecha(texto(form, "starts_at", 20));
  const hasta = deCampoFecha(texto(form, "ends_at", 20));
  if (!title) return { error: "Escribí el título." };
  if (link && !(/^\/(?!\/)/.test(link) || link.startsWith("https://"))) return { error: "El destino tiene que empezar con / o https://" };
  if (desde && hasta && Date.parse(hasta) <= Date.parse(desde)) return { error: "Termina antes de empezar." };
  const db = await createClient();
  const productId = texto(form, "product_id", 40) || null;
  let destino = link || null;
  if (!destino && productId) {
    const { data } = await db.from("products").select("slug").eq("id", productId).maybeSingle();
    if (data) destino = `/productos/${data.slug}`;
  }
  const fila = {
    title, subtitle: texto(form, "subtitle", 200) || null, link: destino, product_id: productId,
    placement: texto(form, "placement", 10), template: texto(form, "template", 10),
    starts_at: desde, ends_at: hasta, active: form.get("active") === "on",
  };
  const { error } = id ? await db.from("store_banners").update(fila).eq("id", id) : await db.from("store_banners").insert(fila);
  if (error) return { error: "No se pudo guardar." };
  revalidatePath("/admin/promociones");
  revalidatePath("/", "layout");
  return { ok: "Guardado." };
}
