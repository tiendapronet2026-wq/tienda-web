import { beforeEach, describe, expect, it, vi } from "vitest";

const signUpMock = vi.fn();
const rpc = vi.fn();

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: "sesion-anonima" }) }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signUp: signUpMock } }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));

import { signUp } from "./auth";

function form() {
  const data = new FormData();
  Object.entries({
    first_name: "Ana",
    last_name: "Prueba",
    email: "ana@example.com",
    password: "clave-larga-1",
    redirect: "/checkout",
  }).forEach(([k, v]) => data.set(k, v));
  return data;
}

describe("registro de un comprador nuevo", () => {
  beforeEach(() => rpc.mockReset());

  it("con sesión inmediata conserva el carrito y sigue al checkout", async () => {
    signUpMock.mockResolvedValue({ data: { user: { id: "u1" }, session: {} }, error: null });
    await expect(signUp(form())).rejects.toThrow("redirect:/checkout");
    expect(rpc).toHaveBeenCalledWith("merge_anonymous_cart", { p_session_id: "sesion-anonima", p_user_id: "u1" });
  });

  it("si falta confirmar el correo, recuerda adónde volver", async () => {
    signUpMock.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });
    await expect(signUp(form())).rejects.toThrow("redirect:/login?mensaje=registro-exitoso&redirect=%2Fcheckout");
    expect(rpc).not.toHaveBeenCalled();
  });
});
