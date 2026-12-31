import { tokenDrive } from "@/lib/digital/drive";
import { claveLocal } from "@/lib/digital/descarga";
import { leerPase } from "@/lib/digital/ticket";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Pasa el archivo de Drive sin guardarlo. Admite rangos, para reanudar. */
export async function GET(request: Request, { params }: { params: Promise<{ ticket: string }> }) {
  const clave = claveLocal();
  const pase = clave ? await leerPase((await params).ticket, clave) : null;
  if (!pase) return new Response("El enlace venció. Pedí uno nuevo desde Mis compras.", { status: 410 });

  const rango = request.headers.get("range");
  const origen = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(pase.id)}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${await tokenDrive()}`, ...(rango ? { Range: rango } : {}) },
    cache: "no-store",
    signal: request.signal,
  });
  if (!origen.ok) return new Response("No se pudo leer el archivo. Avisanos por WhatsApp.", { status: origen.status === 416 ? 416 : 502 });

  const salida = new Headers({
    "Content-Type": origen.headers.get("content-type") ?? "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(pase.n)}`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  });
  for (const k of ["content-length", "content-range"]) {
    const v = origen.headers.get(k);
    if (v) salida.set(k, v);
  }
  if (pase.h) salida.set("ETag", `"${pase.h}"`);
  return new Response(origen.body, { status: origen.status, headers: salida });
}
