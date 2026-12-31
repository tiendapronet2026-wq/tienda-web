import { afterEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/env", () => ({ getSupabasePublishableKey: () => "publica" }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
import { pedirIA } from "./index";

const mensajes = [{ role: "user" as const, content: "hola" }];
afterEach(() => vi.unstubAllGlobals());

describe("pedirIA", () => {
  it("traduce el nombre al rol y devuelve el texto", async () => {
    rpc.mockResolvedValue({ data: { token: "t", url: "https://ia.example" }, error: null });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ok: true, texto: "Hola" })));
    expect(await pedirIA({ rol: "lu", mensajes })).toEqual({ ok: true, texto: "Hola" });
    expect(rpc.mock.calls[0][1].p_role).toBe("ventas");
  });
  it("sin cupo, apagada o caída avisa el motivo sin romper", async () => {
    rpc.mockResolvedValue({ data: { motivo: "cuota" }, error: null });
    expect(await pedirIA({ rol: "lu", mensajes })).toEqual({ ok: false, motivo: "cuota" });
    rpc.mockResolvedValue({ data: { token: "t", url: "https://ia.example" }, error: null });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("red")));
    expect(await pedirIA({ rol: "lu", mensajes })).toEqual({ ok: false, motivo: "error" });
  });
});
