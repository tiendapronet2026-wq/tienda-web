// IA de Tienda Pro (Cloudflare Workers AI, plan gratuito). Ver docs/IA.md.
// No usa claves copiadas a mano: la tienda firma cada pedido y este Worker comprueba la firma
// con la clave pública que la propia tienda publica.

const CLAVE_PUBLICA = "https://www.tiendapro.net/api/ia/clave";
const MODELOS = ["@cf/zai-org/glm-4.7-flash", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"];
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const error = (status, mensaje) => Response.json({ error: mensaje }, { status });

let cache;
async function clavePublica(env) {
  if (cache) return cache;
  const r = await fetch(env.CLAVE_PUBLICA ?? CLAVE_PUBLICA);
  if (!r.ok) throw new Error("sin clave");
  const { clave } = await r.json();
  cache = await crypto.subtle.importKey("raw", bytes(clave), { name: "Ed25519" }, false, ["verify"]);
  return cache;
}

export async function firmaValida(clave, momento, firma, cuerpo, ahora = Date.now()) {
  if (!(Math.abs(ahora / 1000 - Number(momento)) <= 300) || !firma) return false;
  try {
    const huella = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cuerpo)));
    return await crypto.subtle.verify({ name: "Ed25519" }, clave, bytes(firma), new TextEncoder().encode(`${momento}.${huella}`));
  } catch {
    return false;
  }
}

const ia = {
  async fetch(request, env) {
    if (request.method !== "POST") return error(404, "No encontrado");
    const cuerpo = await request.text();
    if (cuerpo.length > 24000) return error(413, "Pedido demasiado largo");
    let clave;
    try {
      clave = await clavePublica(env);
    } catch {
      return error(503, "La tienda no publicó la clave");
    }
    if (!(await firmaValida(clave, request.headers.get("x-momento"), request.headers.get("x-firma"), cuerpo))) {
      cache = undefined;
      return error(401, "Firma inválida");
    }
    const { modelo = MODELOS[0], mensajes, maximo = 512 } = JSON.parse(cuerpo);
    if (!MODELOS.includes(modelo) || !Array.isArray(mensajes) || !mensajes.length) return error(400, "Pedido inválido");
    try {
      const r = await env.AI.run(modelo, { messages: mensajes, max_tokens: Math.min(Number(maximo) || 512, 1024) });
      const texto = r.response ?? r.choices?.[0]?.message?.content ?? "";
      return Response.json({ texto, modelo, uso: r.usage ?? null });
    } catch (e) {
      // En el plan gratuito, al agotar la cuota diaria Workers AI rechaza: no se cobra nada.
      return error(502, String(e?.message ?? e).slice(0, 200));
    }
  },
};

export default ia;
