import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublishableKey } from "@/lib/supabase/env";

export type MensajeIA = { role: "user" | "assistant"; content: string };
export type RespuestaIA = { ok: true; texto: string } | { ok: false; motivo: "apagada" | "cuota" | "error" };

const ROLES_POR_NOMBRE: Record<string, string> = {
  faro: "direccion", lu: "ventas", mati: "operaciones", carlos: "seguridad", nico: "creativo", sofi: "estrategia",
  vale: "redes", juli: "publicidad", vicky: "finanzas", tomi: "tecnologia", caro: "personas",
};

/**
 * Pregunta a un profesional. Solo servidor. `instrucciones` suma contexto (por ejemplo, el catálogo autorizado).
 * Ante cualquier problema devuelve el motivo para que quien llama use su respuesta por reglas.
 */
export async function pedirIA({ rol, mensajes, instrucciones, proposito = "consulta" }: {
  rol: string; mensajes: MensajeIA[]; instrucciones?: string; proposito?: "consulta" | "cliente" | "reunion";
}): Promise<RespuestaIA> {
  try {
    const { data, error } = await createAdminClient().rpc("ai_request", {
      p_role: ROLES_POR_NOMBRE[rol] ?? rol, p_purpose: proposito,
      p_messages: mensajes.slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, 1500) })),
      p_extra: instrucciones ?? null,
    });
    if (error) return { ok: false, motivo: "error" };
    const pedido = data as { token?: string; url?: string; motivo?: string };
    if (!pedido.token || !pedido.url) return { ok: false, motivo: pedido.motivo === "apagada" || pedido.motivo === "cuota" ? pedido.motivo : "error" };
    const r = await fetch(pedido.url, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: pedido.token, wait: true, key: getSupabasePublishableKey() }), signal: AbortSignal.timeout(25_000),
    });
    const salida = (await r.json()) as { ok?: boolean; texto?: string };
    return r.ok && salida.ok && salida.texto ? { ok: true, texto: salida.texto } : { ok: false, motivo: "error" };
  } catch {
    return { ok: false, motivo: "error" };
  }
}
