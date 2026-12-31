// Google Drive con una cuenta de servicio: lee solo lo que el dueño comparte con ella. Solo servidor.
import { createSign } from "node:crypto";

const API = "https://www.googleapis.com/drive/v3";
const ALCANCE = "https://www.googleapis.com/auth/drive.readonly";
const CARPETA = "application/vnd.google-apps.folder";
const CAMPOS = "id,name,mimeType,size,sha256Checksum";

export type ArchivoDrive = { id: string; name: string; mimeType: string; size: number | null; sha256: string | null };

/** La clave JSON de la cuenta de servicio, tal cual o en base64. Sin ella, Drive no está conectado. */
export function credencialDrive(): { client_email: string; private_key: string } | null {
  const crudo = process.env.GOOGLE_DRIVE_CREDENTIAL?.trim();
  if (!crudo) return null;
  try {
    const c = JSON.parse(crudo.startsWith("{") ? crudo : Buffer.from(crudo, "base64").toString("utf8"));
    return c.client_email && c.private_key ? { client_email: c.client_email, private_key: c.private_key } : null;
  } catch {
    return null;
  }
}

let guardado: { token: string; vence: number; de: string } | null = null;

/** Permiso temporal (1 h). `nuevo` pide uno recién emitido, para que dure lo máximo. */
export async function tokenDrive(nuevo = false): Promise<string> {
  const c = credencialDrive();
  if (!c) throw new Error("Drive sin conectar");
  const ahora = Math.floor(Date.now() / 1000);
  if (!nuevo && guardado && guardado.de === c.client_email && guardado.vence > ahora + 300) return guardado.token;
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const cuerpo = `${parte({ alg: "RS256", typ: "JWT" })}.${parte({ iss: c.client_email, scope: ALCANCE, aud: "https://oauth2.googleapis.com/token", iat: ahora, exp: ahora + 3600 })}`;
  const firma = createSign("RSA-SHA256").update(cuerpo).sign(c.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cuerpo}.${firma}` }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Google no aceptó la credencial (${r.status})`);
  const d = (await r.json()) as { access_token: string; expires_in: number };
  guardado = { token: d.access_token, vence: ahora + d.expires_in, de: c.client_email };
  return d.access_token;
}

async function pedir<T>(ruta: string): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { headers: { Authorization: `Bearer ${await tokenDrive()}` }, cache: "no-store" });
  if (!r.ok) throw new Error(`Drive respondió ${r.status}`);
  return (await r.json()) as T;
}

type Crudo = { id: string; name: string; mimeType: string; size?: string; sha256Checksum?: string };
const leer = (a: Crudo): ArchivoDrive => ({
  id: a.id, name: a.name, mimeType: a.mimeType, size: a.size ? Number(a.size) : null, sha256: a.sha256Checksum ?? null,
});

export const datosDrive = async (id: string) =>
  leer(await pedir<Crudo>(`/files/${encodeURIComponent(id)}?fields=${CAMPOS}&supportsAllDrives=true`));

/** Los documentos nativos de Google (Docs, Sheets) no son archivos descargables: se omiten. */
export const descargable = (a: ArchivoDrive) => !a.mimeType.startsWith("application/vnd.google-apps.");

/** Todos los archivos de una carpeta, con sus subcarpetas. */
export async function archivosDeCarpeta(id: string, tope = 500): Promise<ArchivoDrive[]> {
  const salida: ArchivoDrive[] = [];
  const pendientes = [id];
  while (pendientes.length) {
    const carpeta = pendientes.shift()!;
    let pagina = "";
    do {
      const q = new URLSearchParams({
        q: `'${carpeta.replace(/[^\w-]/g, "")}' in parents and trashed = false`, fields: `nextPageToken,files(${CAMPOS})`,
        pageSize: "200", orderBy: "name", supportsAllDrives: "true", includeItemsFromAllDrives: "true", ...(pagina ? { pageToken: pagina } : {}),
      });
      const d = await pedir<{ files: Crudo[]; nextPageToken?: string }>(`/files?${q}`);
      for (const f of d.files) {
        const a = leer(f);
        if (a.mimeType === CARPETA) pendientes.push(a.id);
        else if (descargable(a)) salida.push(a);
        if (salida.length > tope) throw new Error("La carpeta tiene demasiados archivos");
      }
      pagina = d.nextPageToken ?? "";
    } while (pagina);
  }
  return salida;
}
