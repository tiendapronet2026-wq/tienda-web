import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sync = vi.fn();
const events = new Map<string, string | null>();

vi.mock("@/lib/integrations/mercadopago/webhook-secret", () => ({ getMercadoPagoWebhookSecret: () => "s" }));
vi.mock("@/lib/integrations/mercadopago/order-fulfillment", async (original) => ({
  ...(await original<object>()),
  syncMercadoPagoOrderAndFulfill: (...args: unknown[]) => sync(...args),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      insert: async (row: { x_request_id: string; outcome: string }) => {
        if (events.has(row.x_request_id)) return { error: { code: "23505" } };
        events.set(row.x_request_id, row.outcome);
        return { error: null };
      },
      update: (row: { outcome: string }) => ({
        eq: async (_: string, id: string) => void events.set(id, row.outcome),
      }),
      select: () => ({
        eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: { outcome: events.get(id) } }) }),
      }),
    }),
  }),
}));

import { POST } from "./route";

function notice(id: string | null, { requestId = "r1", bodyId = id, secret = "s" } = {}) {
  const manifest = `${id ? `id:${id.toLowerCase()};` : ""}request-id:${requestId};ts:1;`;
  const v1 = createHmac("sha256", secret).update(manifest).digest("hex");
  return new Request(`https://x.test/api?type=order${id ? `&data.id=${id}` : ""}`, {
    method: "POST",
    headers: { "x-request-id": requestId, "x-signature": `ts=1,v1=${v1}` },
    body: JSON.stringify({ type: "order", data: { id: bodyId } }),
  });
}

beforeEach(() => {
  events.clear();
  sync.mockReset().mockResolvedValue({ ok: true, reason: "paid" });
});

describe("webhook de Mercado Pago", () => {
  it("rechaza firma ajena o aviso sin id firmado, sin procesar nada", async () => {
    expect((await POST(notice("ORD1", { secret: "otro" }))).status).toBe(401);
    expect((await POST(notice(null, { bodyId: "ORD1" }))).status).toBe(400);
    expect(sync).not.toHaveBeenCalled();
  });

  it("ignora un id distinto en el cuerpo y usa el firmado", async () => {
    await POST(notice("ORD1", { bodyId: "ORD-AJENO" }));
    expect(sync.mock.calls[0][0]).toBe("ORD1");
  });

  it("descarta el duplicado de un aviso que terminó bien", async () => {
    await POST(notice("ORD1"));
    expect(await (await POST(notice("ORD1"))).json()).toMatchObject({ duplicate: true });
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("si la entrega falló pide reintento y el reintento se procesa", async () => {
    sync.mockResolvedValueOnce({ ok: false, reason: "rpc_error" });
    expect((await POST(notice("ORD1"))).status).toBe(500);
    expect((await POST(notice("ORD1"))).status).toBe(200);
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it("no pide reintento por un importe que no coincide", async () => {
    sync.mockResolvedValue({ ok: false, reason: "amount_mismatch" });
    expect((await POST(notice("ORD1"))).status).toBe(200);
  });
});
