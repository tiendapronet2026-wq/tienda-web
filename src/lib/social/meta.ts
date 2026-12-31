/**
 * Publicación orgánica en la página de Facebook y el Instagram de Tienda Pro (solo servidor).
 * Usa el token del usuario del sistema de Meta; el token de la página se pide en cada operación
 * y no se guarda. Nada de esto crea anuncios ni genera gasto.
 */
const GRAPH = "https://graph.facebook.com/v26.0";

export class ErrorRedes extends Error {}

type Cuenta = { paginaId: string; paginaNombre: string; tokenPagina: string; instagramId: string | null };

function configuracion() {
  const token = process.env.META_SOCIAL_TOKEN?.trim() || process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const paginaId = process.env.META_PAGE_ID?.trim();
  if (!token) throw new ErrorRedes("Falta el token de Meta en el servidor.");
  if (!paginaId) throw new ErrorRedes("Falta META_PAGE_ID en el servidor.");
  return { token, paginaId };
}

async function graph<T>(ruta: string, token: string, datos?: Record<string, string>): Promise<T> {
  const res = await fetch(`${GRAPH}/${ruta}`, {
    method: datos ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}` },
    body: datos ? new URLSearchParams(datos) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
  if (!res.ok || json.error) {
    throw new ErrorRedes(`Meta respondió ${res.status}${json.error?.code ? ` (código ${json.error.code})` : ""}: ${json.error?.message ?? "sin detalle"}`);
  }
  return json;
}

async function cuenta(): Promise<Cuenta> {
  const { token, paginaId } = configuracion();
  const p = await graph<{ name: string; access_token?: string; instagram_business_account?: { id: string } }>(
    `${paginaId}?fields=name,access_token,instagram_business_account`,
    token,
  );
  if (!p.access_token) throw new ErrorRedes("El token no puede administrar la página: faltan permisos.");
  return { paginaId, paginaNombre: p.name, tokenPagina: p.access_token, instagramId: p.instagram_business_account?.id ?? null };
}

/** Comprueba la conexión sin publicar nada. */
export async function comprobarRedes() {
  const c = await cuenta();
  const ig = c.instagramId
    ? await graph<{ username: string; media_count: number }>(`${c.instagramId}?fields=username,media_count`, c.tokenPagina)
    : null;
  return { pagina: c.paginaNombre, instagram: ig?.username ?? null, publicacionesInstagram: ig?.media_count ?? null };
}

function urlHttps(valor: string) {
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    throw new ErrorRedes("La dirección de la imagen no es válida.");
  }
  if (url.protocol !== "https:") throw new ErrorRedes("La imagen tiene que estar en una dirección https.");
  return url.toString();
}

export type Publicacion = {
  destino: "facebook" | "instagram";
  texto: string;
  imagenUrl?: string;
  /** Solo Facebook: Meta acepta entre 10 minutos y 30 días hacia adelante. */
  programarPara?: Date;
};

export async function publicar(p: Publicacion, ahora = new Date()): Promise<{ id: string }> {
  const texto = p.texto.trim();
  if (!texto) throw new ErrorRedes("Escribí el texto de la publicación.");
  const imagen = p.imagenUrl?.trim() ? urlHttps(p.imagenUrl.trim()) : null;

  let segundos: number | null = null;
  if (p.programarPara) {
    if (p.destino === "instagram") throw new ErrorRedes("Instagram no permite programar desde acá.");
    const faltan = p.programarPara.getTime() - ahora.getTime();
    if (!(faltan >= 10 * 60_000 && faltan <= 30 * 86_400_000)) {
      throw new ErrorRedes("La fecha tiene que estar entre 10 minutos y 30 días desde ahora.");
    }
    segundos = Math.floor(p.programarPara.getTime() / 1000);
  }
  if (p.destino === "instagram" && !imagen) throw new ErrorRedes("Instagram necesita una imagen.");

  const c = await cuenta();
  if (p.destino === "facebook") {
    const programacion: Record<string, string> = segundos ? { published: "false", scheduled_publish_time: String(segundos) } : {};
    const r = imagen
      ? await graph<{ id: string; post_id?: string }>(`${c.paginaId}/photos`, c.tokenPagina, { url: imagen, caption: texto, ...programacion })
      : await graph<{ id: string; post_id?: string }>(`${c.paginaId}/feed`, c.tokenPagina, { message: texto, ...programacion });
    return { id: r.post_id ?? r.id };
  }

  if (!c.instagramId) throw new ErrorRedes("La página no tiene un Instagram conectado.");
  const contenedor = await graph<{ id: string }>(`${c.instagramId}/media`, c.tokenPagina, { image_url: imagen!, caption: texto });
  const r = await graph<{ id: string }>(`${c.instagramId}/media_publish`, c.tokenPagina, { creation_id: contenedor.id });
  return { id: r.id };
}
