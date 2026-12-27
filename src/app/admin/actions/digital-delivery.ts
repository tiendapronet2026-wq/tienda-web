"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function upsertDigitalDeliveryResource(formData: FormData) {
  await requireAdmin();
  const productId = String(formData.get("product_id") ?? "").trim();
  const value = String(formData.get("external_resource_id") ?? "").trim();
  // "archivo:ruta" = archivo del depósito privado; cualquier otro valor es una carpeta de Drive.
  const privado = value.startsWith("archivo:");
  const provider = privado ? "supabase_storage" : "google_drive";
  const externalResourceId = privado ? value.slice("archivo:".length).trim() : value;
  const label = String(formData.get("label") ?? "Contenido principal").trim() || "Contenido principal";

  if (!productId || !externalResourceId) {
    return { error: "Producto e ID de recurso (Drive) son obligatorios." };
  }

  const admin = createAdminClient();
  const { data: saved, error } = await admin.from("digital_delivery_resources").upsert(
    {
      product_id: productId,
      provider,
      external_resource_id: externalResourceId,
      label,
      active: true,
    },
    { onConflict: "product_id,provider,label" },
  ).select("id").single<{ id: string }>();

  if (error?.message.includes("derechos_no_acreditados")) {
    return { error: "Primero acreditá el derecho de venta en Inventario digital." };
  }
  if (error) {
    return { error: "No se pudo guardar el recurso de entrega." };
  }

  // La entrega usa un solo recurso activo por producto: el recién guardado reemplaza a los demás.
  const { error: offError } = await admin
    .from("digital_delivery_resources")
    .update({ active: false })
    .eq("product_id", productId)
    .neq("id", saved.id);
  if (offError) {
    return { error: "Se guardó, pero no se pudo desactivar el recurso anterior." };
  }

  revalidatePath(`/admin/productos/${productId}`);
  return { success: "Recurso de entrega guardado." };
}
