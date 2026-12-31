import type { SupabaseClient } from "@supabase/supabase-js";

export type DigitalAccessResult =
  | { ok: true; label: string; accessUrl: string; files: { label: string; url: string }[] }
  | { ok: false; reason: "not_entitled" | "no_resource" | "inactive" };

/** Depósito privado: sin políticas de lectura, solo el servidor firma enlaces. */
export const BUCKET_ENTREGAS = "entregas";
/** Segundos que vive el enlace de descarga. */
export const VIGENCIA_ENLACE_SEGUNDOS = 300;

/** Construye URL de acceso solo server-side; nunca exponer `external_resource_id` en APIs públicas de catálogo. */
export function buildGoogleDriveFolderAccessUrl(externalResourceId: string): string {
  const id = externalResourceId.trim();
  if (!id) return "";
  if (id.startsWith("file:")) return `https://drive.google.com/file/d/${encodeURIComponent(id.slice(5))}/view`;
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

  const { data: resources } = await admin
    .from("digital_delivery_resources")
    .select("label, external_resource_id, active, provider")
    .eq("product_id", ent.product_id)
    .eq("active", true)
    .order("created_at", { ascending: true });

  const validos = ((resources ?? []) as { label: string; external_resource_id: string; provider: string }[]).filter((r) =>
    ["google_drive", "supabase_storage"].includes(r.provider),
  );
  if (!validos.length) {
    return { ok: false, reason: "no_resource" };
  }

  const files: { label: string; url: string }[] = [];
  for (const r of validos) {
    let url = "";
    if (r.provider === "supabase_storage") {
      const { data } = await admin.storage
        .from(BUCKET_ENTREGAS)
        .createSignedUrl(r.external_resource_id, VIGENCIA_ENLACE_SEGUNDOS, { download: true });
      url = data?.signedUrl ?? "";
    } else {
      url = buildGoogleDriveFolderAccessUrl(r.external_resource_id);
    }
    if (url) files.push({ label: r.label, url });
  }
  if (!files.length) {
    return { ok: false, reason: "inactive" };
  }

  return { ok: true, label: files[0].label, accessUrl: files[0].url, files };
}
