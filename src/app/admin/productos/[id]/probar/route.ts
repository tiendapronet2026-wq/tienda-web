import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { BUCKET_ENTREGAS, VIGENCIA_ENLACE_SEGUNDOS, buildGoogleDriveFolderAccessUrl } from "@/lib/digital/access";
import { enlaceProtegido } from "@/lib/digital/descarga";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** El administrador descarga un archivo por el mismo camino que el comprador. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const admin = createAdminClient();
  const { data: r } = await admin.from("digital_delivery_resources")
    .select("provider, external_resource_id, label, file_name, sha256")
    .eq("id", new URL(request.url).searchParams.get("archivo") ?? "").eq("product_id", id).maybeSingle();
  if (!r) return new Response("No existe ese archivo.", { status: 404 });

  let url: string | null | undefined;
  if (r.provider === "supabase_storage") {
    url = (await admin.storage.from(BUCKET_ENTREGAS).createSignedUrl(r.external_resource_id, VIGENCIA_ENLACE_SEGUNDOS, { download: true })).data?.signedUrl;
  } else if (r.external_resource_id.startsWith("file:")) {
    url = await enlaceProtegido(r.external_resource_id.slice(5), r.file_name ?? r.label, r.sha256);
  } else {
    url = buildGoogleDriveFolderAccessUrl(r.external_resource_id);
  }
  if (!url) return new Response("No se pudo preparar la descarga: revisá que Drive esté conectado, que el archivo esté compartido y que no haya cambiado.", { status: 409 });
  return NextResponse.redirect(new URL(url, request.url), 303);
}
