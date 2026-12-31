// Descargador protegido de Tienda Pro (Cloudflare Workers, plan gratuito).
// Recibe un pase cifrado por la tienda y pasa el archivo de Google Drive sin guardarlo.
// Secreto requerido: CLAVE (igual a TIENDAPRO_DESCARGAS_CLAVE en Vercel). Ver docs/ARCHIVOS-GRANDES.md.

const bytes = (b64url) => Uint8Array.from(atob(b64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function leerPase(texto, secreto) {
  try {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tiendapro-descarga:${secreto}`));
    const clave = await crypto.subtle.importKey("raw", d, "AES-GCM", false, ["decrypt"]);
    const datos = bytes(texto);
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: datos.slice(0, 12) }, clave, datos.slice(12));
    const pase = JSON.parse(new TextDecoder().decode(claro));
    return pase.exp * 1000 > Date.now() && pase.t ? pase : null;
  } catch {
    return null;
  }
}

const descargador = {
  async fetch(request, env) {
    const ruta = new URL(request.url).pathname.match(/^\/descarga\/([\w-]+)$/);
    if (!ruta || (request.method !== "GET" && request.method !== "HEAD")) return new Response("No encontrado", { status: 404 });
    const pase = env.CLAVE ? await leerPase(ruta[1], env.CLAVE) : null;
    if (!pase) return new Response("El enlace venció. Pedí uno nuevo desde Mis compras.", { status: 410 });

    const rango = request.headers.get("range");
    const origen = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(pase.id)}?alt=media&supportsAllDrives=true`, {
      method: request.method,
      headers: { Authorization: `Bearer ${pase.t}`, ...(rango ? { Range: rango } : {}) },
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
  },
};

export default descargador;
