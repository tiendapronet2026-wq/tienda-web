// Worker de IA de Tienda Pro. No guarda claves (la publicable de Supabase llega en cada pedido): canjea una ficha de un solo uso en la base,
// pregunta al modelo gratuito de Workers AI y escribe la respuesta. Sin ficha válida no gasta nada.
const MODELOS = ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/google/gemma-4-26b-a4b-it"];

const BASE = "https://dnptsudsxrcamtxfiszh.supabase.co";

async function rpc(key, nombre, datos) {
  const r = await fetch(`${BASE}/rest/v1/rpc/${nombre}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify(datos),
  });
  if (!r.ok) throw new Error(`${nombre} ${r.status}`);
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}

async function trabajar(env, key, token) {
  const pedido = await rpc(key, "ai_claim", { p_token: token });
  if (!pedido) return { ok: false, motivo: "ficha" };
  const mensajes = [{ role: "system", content: pedido.system }, ...pedido.messages];
  let error = "sin respuesta";
  for (const modelo of MODELOS) {
    try {
      const r = await env.AI.run(modelo, { messages: mensajes, max_tokens: pedido.max_tokens });
      const texto = String(r?.response ?? r?.choices?.[0]?.message?.content ?? "").trim();
      if (!texto) continue;
      await rpc(key, "ai_complete", { p_token: token, p_ok: true, p_text: texto, p_model: modelo, p_in: r?.usage?.prompt_tokens ?? null, p_out: r?.usage?.completion_tokens ?? null });
      return { ok: true, texto, modelo };
    } catch (e) {
      error = String(e?.message ?? e).slice(0, 300);
    }
  }
  await rpc(key, "ai_complete", { p_token: token, p_ok: false, p_text: error });
  return { ok: false, motivo: "modelo" };
}

const worker = {
  async fetch(request, env, ctx) {
    if (request.method !== "POST") return Response.json({ servicio: "tiendapro-ia" });
    const { token, wait, key } = await request.json().catch(() => ({}));
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/i.test(token) || typeof key !== "string") return Response.json({ ok: false }, { status: 400 });
    if (wait === false) {
      ctx.waitUntil(trabajar(env, key, token).catch((e) => console.error(e.message)));
      return Response.json({ ok: true }, { status: 202 });
    }
    return Response.json(await trabajar(env, key, token).catch(() => ({ ok: false, motivo: "error" })));
  },
};
export default worker;
