import { describe, expect, it, vi } from "vitest";
import type { SalesMessagingProvider } from "@/lib/sales/providers/types";
import { handleIncomingMessengerMessages } from "./messenger-handler";

function mockAdmin(overrides?: {
  inboundDuplicate?: boolean;
  conversation?: Record<string, unknown>;
}) {
  const conversation = {
    id: "conv-1",
    channel: "facebook_messenger",
    external_user_id: "USER1",
    tracking_token: "tok123",
    state: "new",
    handoff_requested: false,
    fallback_count: 0,
    last_message_at: new Date().toISOString(),
    ...overrides?.conversation,
  };

  const inboundInsert = vi.fn().mockResolvedValue(
    overrides?.inboundDuplicate ? { error: { code: "23505" } } : { error: null },
  );

  return {
    from: (table: string) => {
      if (table === "sales_conversations") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: conversation, error: null }),
              }),
              maybeSingle: async () => ({ data: conversation, error: null }),
            }),
          }),
          insert: () => ({
            select: () => ({
              single: async () => ({ data: conversation, error: null }),
            }),
          }),
          update: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }
      if (table === "sales_messages") {
        const lectura: unknown = new Proxy({}, { get: (_, k) => k === "then" ? (ok: (v: unknown) => void) => ok({ data: [], error: null }) : () => lectura });
        return { insert: inboundInsert, select: () => lectura };
      }
      // Catálogo vacío: toda consulta encadenada devuelve cero filas.
      const vacio: unknown = new Proxy({}, { get: (_, k) => k === "then" ? (ok: (v: unknown) => void) => ok({ data: [], error: null }) : () => vacio });
      return vacio;
    },
    inboundInsert,
  };
}

describe("handleIncomingMessengerMessages", () => {
  it("usa la IA cuando es fiel al catálogo y las reglas cuando inventa un precio", async () => {
    const sendText = vi.fn().mockResolvedValue({ ok: true });
    const provider = { channel: "facebook_messenger", sendText } as unknown as SalesMessagingProvider;
    const msg = (id: string) => [{ externalUserId: "USER1", providerMessageId: id, text: "Hola", timestamp: 1, isEcho: false }];
    const con = (texto: string) => async () => ({ ok: true as const, texto });
    await handleIncomingMessengerMessages(mockAdmin() as never, provider, msg("a"), undefined, true, con("¡Hola! Soy Lu."));
    await handleIncomingMessengerMessages(mockAdmin() as never, provider, msg("b"), undefined, true, con("Hoy sale $1"));
    expect(sendText.mock.calls[0][0].text).toBe("¡Hola! Soy Lu.");
    expect(sendText.mock.calls[1][0].text).toMatch(/catálogo/);
  });

  it("procesa SALUDO y envía respuesta", async () => {
    const sendText = vi.fn().mockResolvedValue({ ok: true });
    const provider: SalesMessagingProvider = {
      channel: "facebook_messenger",
      verifyWebhook: () => ({ ok: false }),
      verifyPostSignature: () => true,
      parseIncomingEvents: () => ({ messages: [], ignored: 0 }),
      sendText,
    };

    const admin = mockAdmin();
    const result = await handleIncomingMessengerMessages(
      admin as never,
      provider,
      [
        {
          externalUserId: "USER1",
          providerMessageId: "mid-1",
          text: "Hola",
          timestamp: 1,
          isEcho: false,
        },
      ],
    );

    expect(result.processed).toBe(1);
    expect(sendText).toHaveBeenCalledOnce();
    expect(sendText.mock.calls[0][0].text).toMatch(/Hola/i);
  });

  it("en modo solo recepción guarda el mensaje y no contesta", async () => {
    const sendText = vi.fn();
    const admin = mockAdmin();
    const provider = { channel: "whatsapp_business", sendText } as unknown as SalesMessagingProvider;
    const result = await handleIncomingMessengerMessages(
      admin as never,
      provider,
      [{ externalUserId: "U", providerMessageId: "m9", text: "Hola", timestamp: 1, isEcho: false }],
      undefined,
      false,
    );
    expect(result.skipped).toBe(1);
    expect(admin.inboundInsert).toHaveBeenCalledOnce();
    expect(sendText).not.toHaveBeenCalled();
  });

  it("evento duplicado no duplica respuesta", async () => {
    const sendText = vi.fn().mockResolvedValue({ ok: true });
    const provider: SalesMessagingProvider = {
      channel: "facebook_messenger",
      verifyWebhook: () => ({ ok: false }),
      verifyPostSignature: () => true,
      parseIncomingEvents: () => ({ messages: [], ignored: 0 }),
      sendText,
    };

    const admin = mockAdmin({ inboundDuplicate: true });
    const result = await handleIncomingMessengerMessages(
      admin as never,
      provider,
      [
        {
          externalUserId: "USER1",
          providerMessageId: "mid-dup",
          text: "Hola",
          timestamp: 1,
          isEcho: false,
        },
      ],
    );

    expect(result.duplicates).toBe(1);
    expect(sendText).not.toHaveBeenCalled();
  });
});
