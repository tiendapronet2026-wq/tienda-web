// Arma la dirección de descarga protegida de un archivo de Drive. Solo servidor.
import { datosDrive, tokenDrive } from "@/lib/digital/drive";
import { crearPase } from "@/lib/digital/ticket";

/** Una hora: alcanza para reanudar una descarga grande sin dejar el pase abierto. */
export const VIGENCIA_PASE_SEGUNDOS = 3600;

/**
 * Descargador externo sin límite de tiempo (Cloudflare Worker). Opcional: sin él descarga la
 * propia tienda, que corta a los 5 minutos en el plan actual.
 */
function descargadorExterno() {
  const url = process.env.TIENDAPRO_DESCARGAS_URL?.trim().replace(/\/+$/, "");
  const clave = process.env.TIENDAPRO_DESCARGAS_CLAVE?.trim();
  return url && clave && clave.length >= 32 ? { url, clave } : null;
}

export const claveLocal = () => process.env.INTEGRATION_CREDENTIALS_KEY?.trim() || null;

/**
 * null = no se puede entregar de forma protegida. Si el archivo cambió desde que se
 * vinculó (otra huella), tampoco: hay que volver a vincularlo.
 */
export async function enlaceProtegido(fileId: string, nombre: string, huella: string | null): Promise<string | null> {
  try {
    const actual = await datosDrive(fileId);
    if (huella && actual.sha256 && huella !== actual.sha256) return null;
    const externo = descargadorExterno();
    const clave = externo?.clave ?? claveLocal();
    if (!clave) return null;
    const pase = await crearPase(
      { id: fileId, n: nombre || actual.name, ...(actual.sha256 ? { h: actual.sha256 } : {}), exp: Math.floor(Date.now() / 1000) + VIGENCIA_PASE_SEGUNDOS, ...(externo ? { t: await tokenDrive(true) } : {}) },
      clave,
    );
    return `${externo?.url ?? ""}/descarga/${pase}`;
  } catch {
    return null;
  }
}
