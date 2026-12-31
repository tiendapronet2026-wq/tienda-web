// Pase de descarga cifrado: el comprador lo recibe en la dirección y no puede leerlo ni alterarlo.
// Solo Web Crypto: el mismo formato lo abre cloudflare/descargas/worker.js.

export type Pase = {
  /** Identificador del archivo en Drive. Nunca viaja sin cifrar. */
  id: string;
  /** Nombre con el que se descarga. */
  n: string;
  /** Huella del archivo: permite al navegador reanudar sin mezclar versiones. */
  h?: string;
  /** Vencimiento, en segundos. */
  exp: number;
  /** Permiso temporal de Google; solo cuando descarga el Worker. */
  t?: string;
};

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");

async function clave(secreto: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tiendapro-descarga:${secreto}`));
  return crypto.subtle.importKey("raw", d, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function crearPase(pase: Pase, secreto: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await clave(secreto), new TextEncoder().encode(JSON.stringify(pase)));
  return b64(new Uint8Array([...iv, ...new Uint8Array(cifrado)]));
}

export async function leerPase(texto: string, secreto: string, ahora = Date.now()): Promise<Pase | null> {
  try {
    const datos = new Uint8Array(Buffer.from(texto, "base64url"));
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: datos.slice(0, 12) }, await clave(secreto), datos.slice(12));
    const pase = JSON.parse(new TextDecoder().decode(claro)) as Pase;
    return pase.exp * 1000 > ahora ? pase : null;
  } catch {
    return null;
  }
}
