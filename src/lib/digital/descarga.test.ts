import { generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import descargador, { leerPase as leerEnWorker } from "../../../cloudflare/descargas/worker.js";
import { enlaceProtegido } from "./descarga";
import { archivosDeCarpeta, tokenDrive } from "./drive";
import { crearPase, leerPase } from "./ticket";

const CLAVE = "clave-de-prueba-clave-de-prueba-32";
const enUnaHora = Math.floor(Date.now() / 1000) + 3600;
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });

function conectar(sha = "a".repeat(64)) {
  vi.stubEnv("GOOGLE_DRIVE_CREDENTIAL", JSON.stringify({ client_email: "prueba@ejemplo.invalid", private_key: privateKey }));
  vi.stubEnv("INTEGRATION_CREDENTIALS_KEY", CLAVE);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.includes("oauth2")) return Response.json({ access_token: "token-de-prueba", expires_in: 3600 });
    if (url.includes("/files?")) {
      const sub = url.includes("sub123");
      return Response.json({ files: sub
        ? [{ id: "b", name: "video.mp4", mimeType: "video/mp4", size: "3000000000" }]
        : [{ id: "sub123", name: "Módulo 2", mimeType: "application/vnd.google-apps.folder" }, { id: "d", name: "Apunte", mimeType: "application/vnd.google-apps.document" }] });
    }
    return Response.json({ id: "abc", name: "curso.zip", mimeType: "application/zip", size: "759821136", sha256Checksum: sha });
  }));
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("pase de descarga", () => {
  it("se abre con la clave correcta y vence", async () => {
    const t = await crearPase({ id: "abc", n: "curso.zip", exp: enUnaHora }, CLAVE);
    expect(t).not.toContain("abc123");
    expect((await leerPase(t, CLAVE))?.id).toBe("abc");
    expect(await leerPase(t, "otra")).toBeNull();
    expect(await leerPase(t, CLAVE, (enUnaHora + 1) * 1000)).toBeNull();
    expect(await leerPase(`${t.slice(0, -4)}AAAA`, CLAVE)).toBeNull();
  });

  it("el Worker abre el mismo formato y exige el permiso de Google", async () => {
    expect((await leerEnWorker(await crearPase({ id: "abc", n: "x", exp: enUnaHora, t: "g" }, CLAVE), CLAVE))?.t).toBe("g");
    expect(await leerEnWorker(await crearPase({ id: "abc", n: "x", exp: enUnaHora }, CLAVE), CLAVE)).toBeNull();
    const r = await descargador.fetch(new Request("https://d.example/descarga/falso"), { CLAVE });
    expect(r.status).toBe(410);
  });
});

describe("Drive protegido", () => {
  it("sin credencial no hay enlace", async () => {
    expect(await enlaceProtegido("abc", "curso.zip", null)).toBeNull();
  });

  it("entrega un enlace de la tienda, sin el identificador del original", async () => {
    conectar();
    const url = await enlaceProtegido("abc", "curso.zip", "a".repeat(64));
    expect(url).toMatch(/^\/descarga\/[\w-]+$/);
    expect(url).not.toContain("drive.google");
  });

  it("no entrega un archivo que cambió", async () => {
    conectar("b".repeat(64));
    expect(await enlaceProtegido("abc", "curso.zip", "a".repeat(64))).toBeNull();
  });

  it("se conecta sin claves con la identidad de Vercel", async () => {
    conectar();
    vi.stubEnv("GOOGLE_DRIVE_CREDENTIAL", "");
    vi.stubEnv("GCP_SERVICE_ACCOUNT", "lector@ejemplo.invalid");
    vi.stubEnv("GCP_WORKLOAD_PROVIDER", "projects/123/locations/global/workloadIdentityPools/vercel/providers/vercel");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "identidad-de-prueba");
    const pedidos: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      pedidos.push(url);
      if (url.includes("sts.googleapis")) return Response.json({ access_token: "federado" });
      return Response.json({ accessToken: "de-la-cuenta", expireTime: new Date(Date.now() + 3600_000).toISOString() });
    }));
    expect(await tokenDrive(true)).toBe("de-la-cuenta");
    expect(pedidos[1]).toContain("generateAccessToken");
  });

  it("recorre subcarpetas y omite documentos nativos", async () => {
    conectar();
    expect((await archivosDeCarpeta("raiz")).map((a) => [a.name, a.size])).toEqual([["video.mp4", 3000000000]]);
  });
});
