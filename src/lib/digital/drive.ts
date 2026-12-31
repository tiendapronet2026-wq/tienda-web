// Google Drive con una cuenta de servicio: lee solo lo que el dueño comparte con ella. Solo servidor.
import { createSign } from "node:crypto";

const API = "https://www.googleapis.com/drive/v3";
const ALCANCE = "https://www.googleapis.com/auth/drive.readonly";
const CARPETA = "application/vnd.google-apps.folder";
const CAMPOS = "id,name,mimeType,size,sha256Checksum";

export type ArchivoDrive = { id: string; name: string; mimeType: string; size: number | null; sha256: string | null };

export type CredencialDrive = { client_email: string } & ({ private_key: string } | { proveedor: string });

const PROVEEDOR = /^projects\/\d+\/locations\/global\/workloadIdentityPools\/[\w-]+\/providers\/[\w-]+$/;

/**
 * Sin claves (preferido): federación de identidad entre Vercel y Google, con dos datos que no son
 * secretos. Alternativa: la clave JSON de la cuenta de servicio. Sin ninguna, Drive no está conectado.
 */
export function credencialDrive(): CredencialDrive | null {
  const correo = process.env.GCP_SERVICE_ACCOUNT?.trim();
  const proveedor = process.env.GCP_WORKLOAD_PROVIDER?.trim();
  if (correo && proveedor && PROVEEDOR.test(proveedor)) return { client_email: correo, proveedor };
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

/** El identificador firmado que Vercel pone en cada pedido a una función. */
async function identidadVercel(): Promise<string> {
  let t: string | null | undefined;
  try {
    t = (await (await import("next/headers")).headers()).get("x-vercel-oidc-token");
  } catch {
    t = null; // fuera de un pedido
  }
  t ||= process.env.VERCEL_OIDC_TOKEN;
  if (!t) throw new Error("Vercel no envió la identidad del proyecto");
  return t;
}

async function google<T>(url: string, init: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, method: "POST", cache: "no-store" });
  if (!r.ok) throw new Error(`Google no aceptó la identidad (${r.status})`);
  return (await r.json()) as T;
}

async function conFederacion(correo: string, proveedor: string) {
  const sts = await google<{ access_token: string }>("https://sts.googleapis.com/v1/token", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      scope: "https://www.googleapis.com/auth/cloud-platform",
      audience: `//iam.googleapis.com/${proveedor}`,
      subjectToken: await identidadVercel(),
    }),
  });
  // El permiso final es el de la cuenta de servicio, limitado a leer Drive.
  const d = await google<{ accessToken: string; expireTime: string }>(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(correo)}:generateAccessToken`,
    { headers: { Authorization: `Bearer ${sts.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify({ scope: [ALCANCE], lifetime: "3600s" }) },
  );
  return { token: d.accessToken, vence: Math.floor(new Date(d.expireTime).getTime() / 1000) };
}

async function conClave(correo: string, clave: string) {
  const ahora = Math.floor(Date.now() / 1000);
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const cuerpo = `${parte({ alg: "RS256", typ: "JWT" })}.${parte({ iss: correo, scope: ALCANCE, aud: "https://oauth2.googleapis.com/token", iat: ahora, exp: ahora + 3600 })}`;
  const firma = createSign("RSA-SHA256").update(cuerpo).sign(clave, "base64url");
  const d = await google<{ access_token: string; expires_in: number }>("https://oauth2.googleapis.com/token", {
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${cuerpo}.${firma}` }),
  });
  return { token: d.access_token, vence: ahora + d.expires_in };
}

/** Permiso temporal (1 h). `nuevo` pide uno recién emitido, para que dure lo máximo. */
export async function tokenDrive(nuevo = false): Promise<string> {
  const c = credencialDrive();
  if (!c) throw new Error("Drive sin conectar");
  const ahora = Math.floor(Date.now() / 1000);
  if (!nuevo && guardado && guardado.de === c.client_email && guardado.vence > ahora + 300) return guardado.token;
  const d = "proveedor" in c ? await conFederacion(c.client_email, c.proveedor) : await conClave(c.client_email, c.private_key);
  guardado = { ...d, de: c.client_email };
  return d.token;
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
