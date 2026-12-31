import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { clavePublicaIA, firmarPedidoIA } from "./firma";
import { firmaValida } from "../../../cloudflare/ia/worker.js";

beforeAll(() => vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "valor-de-prueba"));
afterAll(() => vi.unstubAllEnvs());

describe("firma de pedidos de IA", () => {
  const importar = () =>
    crypto.subtle.importKey("raw", Buffer.from(clavePublicaIA()!, "base64"), { name: "Ed25519" }, false, ["verify"]);

  it("el Worker acepta lo que firma la tienda", async () => {
    const momento = Math.floor(Date.now() / 1000);
    expect(await firmaValida(await importar(), momento, firmarPedidoIA("{}", momento), "{}")).toBe(true);
  });

  it("rechaza un cuerpo cambiado, una firma vieja o sin firma", async () => {
    const momento = Math.floor(Date.now() / 1000);
    const clave = await importar();
    expect(await firmaValida(clave, momento, firmarPedidoIA("{}", momento), '{"a":1}')).toBe(false);
    expect(await firmaValida(clave, momento - 900, firmarPedidoIA("{}", momento - 900), "{}")).toBe(false);
    expect(await firmaValida(clave, momento, null, "{}")).toBe(false);
  });
});
