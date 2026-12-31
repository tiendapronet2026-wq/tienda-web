import { describe, expect, it, vi } from "vitest";

const updates: Record<string, unknown>[] = [];
const rpc = vi.fn(async () => ({ error: null }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "p1", price: 100, status: "borrador", attributes: {} } }) }) }),
      update: (fila: Record<string, unknown>) => {
        updates.push(fila);
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));

import { guardarPrecios } from "./ficha";

const form = (datos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(datos)) f.set(k, v);
  return f;
};

describe("Gate 3B: el precio de venta solo cambia por la adopción auditada", () => {
  it("no viaja en el UPDATE aunque el formulario lo mande", async () => {
    await guardarPrecios({}, form({ id: "p1", price: "150" }));
    expect(updates[0]).not.toHaveProperty("price");
    expect(rpc).toHaveBeenCalledWith("adopt_product_pricing", expect.objectContaining({ p_adopted_price: 150 }));
  });
});
