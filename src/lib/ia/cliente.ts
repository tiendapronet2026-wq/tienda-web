import "server-only";
import { firmarPedidoIA } from "./firma";

const URL_IA = "https://tiendapro-ia.tiendapro-net-2026.workers.dev";

export type MensajeIA = { role: "system" | "user" | "assistant"; content: string };

export type RespuestaIA = { ok: true; texto: string; modelo: string } | { ok: false; error: string };

/** Pide texto a Workers AI (cuota diaria gratuita). Nunca lanza: quien llama decide el respaldo. */
export async function pedirIA(
  mensajes: MensajeIA[],
  opciones: { modelo?: string; maximo?: number } = {}
): Promise<RespuestaIA> {
  const cuerpo = JSON.stringify({ mensajes, ...opciones });
  const momento = Math.floor(Date.now() / 1000);
  const firma = firmarPedidoIA(cuerpo, momento);
  if (!firma) return { ok: false, error: "Falta la configuración del servidor" };
  try {
    const r = await fetch(process.env.TIENDAPRO_IA_URL || URL_IA, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-momento": String(momento), "x-firma": firma },
      body: cuerpo,
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    const datos = (await r.json()) as { texto?: string; modelo?: string; error?: string };
    if (!r.ok || !datos.texto) return { ok: false, error: datos.error ?? `IA sin respuesta (${r.status})` };
    return { ok: true, texto: datos.texto, modelo: datos.modelo ?? "" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "IA no disponible" };
  }
}
