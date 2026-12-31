import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mercadoPagoTestToken } from "./test-mode";

const reply = (body: object) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => {
  vi.stubEnv("MERCADOPAGO_TEST_ACCESS_TOKEN", "");
  vi.stubEnv("MERCADOPAGO_CLIENT_ID", "id");
  vi.stubEnv("MERCADOPAGO_CLIENT_SECRET", "secreto");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("credencial de prueba", () => {
  it("acepta solo una respuesta de prueba", async () => {
    vi.stubGlobal("fetch", reply({ access_token: "TEST-1", live_mode: false }));
    expect(await mercadoPagoTestToken()).toEqual({ token: "TEST-1" });
  });

  it("rechaza una credencial de producción", async () => {
    vi.stubGlobal("fetch", reply({ access_token: "APP_USR-1", live_mode: true }));
    expect(await mercadoPagoTestToken()).not.toHaveProperty("token");
  });
});
