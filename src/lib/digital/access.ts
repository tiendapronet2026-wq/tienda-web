import type { SupabaseClient } from "@supabase/supabase-js";

export type DigitalAccessResult =
  | { ok: true; label: string; accessUrl: string }
  | { ok: false; reason: "not_entitled" | "no_resource" | "inactive" };

/** Depósito privado: sin políticas de lectura, solo el servidor firma enlaces. */
export const BUCKET_ENTREGAS = "entregas";
/** Segundos que vive el enlace de descarga. */
export const VIGENCIA_ENLACE_SEGUNDOS = 300;

/** Construye URL de acceso solo server-side; nunca exponer `external_resource_id` en APIs públicas de catálogo. */
export function buildGoogleDriveFolderAccessUrl(externalResourceId: string): string {
  const id = externalResourceId.trim();
  if (!id) return "";
  return `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;
}

export async function resolveDigitalAccessForEntitlement(
  admin: SupabaseClient,
  entitlementId: string,
  userId: string,
): Promise<DigitalAccessResult> {
  const { data: ent } = await admin
    .from("digital_entitlements")
    .select("id, status, product_id, user_id")
    .eq("id", entitlementId)
    .maybeSingle<{
      id: string;
      status: string;
      product_id: string;
      user_id: string;
    }>();

  if (!ent || ent.user_id !== userId || ent.status !== "active") {
    return { ok: false, reason: "not_entitled" };
  }

  const { data: resource } = await admin
    .from("digital_delivery_resources")
    .select("label, external_resource_id, active, provider")
    .eq("product_id", ent.product_id)
    .eq("active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle<{
      label: string;
      external_resource_id: string;
      active: boolean;
      provider: string;
    }>();

  if (!resource || !["google_drive", "supabase_storage"].includes(resource.provider)) {
    return { ok: false, reason: "no_resource" };
  }

  let accessUrl = "";
  if (resource.provider === "supabase_storage") {
    const { data } = await admin.storage
      .from(BUCKET_ENTREGAS)
      .createSignedUrl(resource.external_resource_id, VIGENCIA_ENLACE_SEGUNDOS, { download: true });
    accessUrl = data?.signedUrl ?? "";
  } else {
    accessUrl = buildGoogleDriveFolderAccessUrl(resource.external_resource_id);
  }
  if (!accessUrl) {
    return { ok: false, reason: "inactive" };
  }

  return { ok: true, label: resource.label, accessUrl };
}
