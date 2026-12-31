import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { comprobarRedes, publicar } from "./meta";

const llamadas: { url: string; metodo: string; cuerpo: string }[] = [];

beforeEach(() => {
  llamadas.length = 0;
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "token-de-prueba");
  vi.stubEnv("META_SOCIAL_TOKEN", "");
  vi.stubEnv("META_PAGE_ID", "111");
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    llamadas.push({ url, metodo: init.method ?? "GET", cuerpo: String(init.body ?? "") });
    if (url.includes("111?fields")) return Response.json({ name: "Tienda Pro", access_token: "pagina", instagram_business_account: { id: "222" } });
    if (url.includes("222?fields")) return Response.json({ username: "tiendapro.oficial", media_count: 1 });
    return Response.json({ id: "9" });
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("publicación en redes", () => {
  it("comprueba la conexión sin escribir nada", async () => {
    await expect(comprobarRedes()).resolves.toMatchObject({ pagina: "Tienda Pro", instagram: "tiendapro.oficial" });
    expect(llamadas.every((l) => l.metodo === "GET" && !l.url.includes("token-de-prueba"))).toBe(true);
  });

  it("programa en Facebook sin publicar al momento", async () => {
    const ahora = new Date("2027-01-02T12:00:00Z");
    await publicar({ destino: "facebook", texto: "Hola", programarPara: new Date("2027-01-03T12:00:00Z") }, ahora);
    expect(llamadas.at(-1)?.cuerpo).toContain("published=false");
  });

  it("en Instagram crea el contenedor y después lo publica", async () => {
    await publicar({ destino: "instagram", texto: "Hola", imagenUrl: "https://www.tiendapro.net/a.jpg" });
    expect(llamadas.map((l) => l.url.split("/").at(-1))).toEqual(expect.arrayContaining(["media", "media_publish"]));
  });

  it("rechaza pedidos inválidos antes de llamar a Meta", async () => {
    await expect(publicar({ destino: "instagram", texto: "Hola" })).rejects.toThrow("imagen");
    await expect(publicar({ destino: "facebook", texto: " " })).rejects.toThrow("texto");
    await expect(publicar({ destino: "facebook", texto: "a", imagenUrl: "http://x.com/a.jpg" })).rejects.toThrow("https");
    expect(llamadas).toHaveLength(0);
  });
});
