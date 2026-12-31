import { createHash } from "node:crypto";
import { BUCKET_ENTREGAS } from "@/lib/digital/access";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Segundos que viven los enlaces de los archivos incluidos en un respaldo. */
const VIGENCIA = 600;

type Datos = { tablas: Record<string, unknown[]>; archivos: { bucket: string; nombre: string; bytes: number; url?: string }[] };

/** Respaldo completo para la copia externa. Solo con una clave cuya huella esté registrada. */
export async function GET(request: Request) {
  const clave = request.headers.get("authorization")?.match(/^Bearer ([\w-]{32,200})$/)?.[1];
  if (!clave) return new Response("No autorizado", { status: 401 });

  const admin = createAdminClient();
  const { data: acceso } = await admin.from("respaldo_acceso").select("token_sha256")
    .eq("token_sha256", createHash("sha256").update(clave).digest("hex")).is("revocado_at", null).maybeSingle();
  if (!acceso) return new Response("No autorizado", { status: 401 });

  const { data, error } = await admin.rpc("respaldo_datos");
  if (error || !data) return new Response("No se pudo armar el respaldo", { status: 500 });
  const datos = data as Datos;

  for (const a of datos.archivos) {
    if (![BUCKET_ENTREGAS, "product-images", "quote-attachments"].includes(a.bucket)) continue;
    const { data: firmado } = await admin.storage.from(a.bucket).createSignedUrl(a.nombre, VIGENCIA);
    a.url = firmado?.signedUrl;
  }

  await admin.from("respaldo_registro").insert({
    filas: Object.values(datos.tablas).reduce((n, t) => n + t.length, 0),
    archivos: datos.archivos.length,
  });
  return new Response(JSON.stringify(datos), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
