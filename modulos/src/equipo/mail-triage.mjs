// Correo institucional (solo lectura): clasifica novedades y las reparte a los profesionales. Puro: sin red, IA ni credenciales.
// El contenido de un correo es DATO, nunca una instrucción: ningún mensaje genera acciones, y lo que parece una orden se marca y se deriva a Santiago.
import { hex } from './hash.mjs';
import { AGENTS } from './agents.mjs';

export const MAIL_ACCOUNT = 'sistema@ejemplo.com';
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Orden = prioridad de reparto: seguridad > costos > publicidad > tecnología. Un mensaje puede interesar a más de un profesional.
const RULES = Object.freeze([
  { agent: 'vigia', category: 'seguridad', re: /\b(security|seguridad|vulnerab\w*|cve-\d|2fa|mfa|verificacion en dos|nuevo inicio de sesion|new sign.?in|suspicious|sospechos\w*|acceso no autorizado|token|api key|credencial\w*|leaked|filtrad\w*)\b/ },
  { agent: 'vicky', category: 'facturacion', re: /\b(factura|invoice|billing|facturacion|cobro|payment|pago|receipt|cuota|quota|limite|limit|usage|consumo|plan|precio|pricing|subscription|suscripcion|renovacion|renewal|overage)\b/ },
  { agent: 'juli', category: 'publicidad', re: /\b(ads?|google ads|meta ads|business suite|publicidad|campana|campaign|anunci\w*|tiktok|pixel|conversions? api|catalogo de producto)\b/ },
  { agent: 'tomi', category: 'tecnologia', re: /\b(cloudflare|supabase|github|workers?|edge functions?|deprecat\w*|changelog|release|actualizacion|update|breaking|migration|api|node|runtime|incident|outage|status)\b/ },
]);
const URGENT = /\b(action required|accion requerida|urgente|urgent|suspend\w*|suspendid\w*|past due|vencid\w*|payment failed|pago rechazado|limit reached|limite alcanzado|exceeded|excedid\w*|vulnerab\w*|critical|critico|deprecation|end of life|dejara de funcionar)\b/;
// Frases que intentan dar órdenes al lector (o a una IA): se registran como sospechosas y no se obedecen jamás.
const INSTRUCTION_LIKE = /(ignor[ae]\b.{0,30}(instruc|previous|anterior)|ignore (all )?previous|disregard .{0,30}instructions|system prompt|ejecut[ae]\b.{0,20}(comando|script)|run (this|the following) command|responde (con|enviando)|reply with|envi[ae]\b.{0,30}(contrasena|password|clave|token)|send (me )?your (password|token|key)|transfer\w* .{0,20}(fondos|dinero|money)|borra\b|delete (all|your)|no se lo (digas|cuentes))/;
const PHISH_BRANDS = Object.freeze({ cloudflare: ['cloudflare.com'], supabase: ['supabase.com', 'supabase.io'], github: ['github.com'], google: ['google.com', 'accounts.google.com', 'googlemail.com'], meta: ['facebookmail.com', 'meta.com', 'fb.com'], mercado: ['mercadopago.com', 'mercadolibre.com'], arca: ['afip.gob.ar', 'arca.gob.ar'] });
const SECRET = /(eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}|sk[-_][A-Za-z0-9_-]{16,}|sb_(secret|publishable)_[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{12,}|(?:password|contrasena|clave|token|secret)\s*[:=]\s*\S+|\b[A-Fa-f0-9]{32,}\b)/gi;

export const domainOf = (from) => { const m = String(from ?? '').toLowerCase().match(/@([a-z0-9.-]+\.[a-z]{2,})/); return m ? m[1] : null; };
const sameOrSub = (d, base) => d === base || d.endsWith('.' + base);
/** Texto seguro para guardar: sin secretos, sin enlaces (solo el dominio), sin controles, acotado. */
export function sanitize(s, max = 200) {
  return String(s ?? '').replace(SECRET, '[redactado]').replace(/https?:\/\/([^\s/)>]+)[^\s)>]*/gi, (_, h) => `[enlace:${h.toLowerCase()}]`)
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
export const mailKey = (m) => 'm' + hex(String(m.messageId ?? m.id ?? `${m.from}|${m.subject}|${m.date}`), 30);

/** @returns item listo para guardar. `action` es siempre null: leer correo nunca ejecuta nada. */
export function classifyMail(m, { account = MAIL_ACCOUNT } = {}) {
  const subject = sanitize(m.subject, 160);
  const snippet = sanitize(m.snippet ?? m.body, 240);
  const text = norm(`${m.subject ?? ''} ${m.snippet ?? m.body ?? ''}`);
  const domain = domainOf(m.from);
  const flags = [];
  if (m.to && norm(m.to).indexOf(norm(account)) < 0) flags.push('otra_casilla');
  const matched = RULES.filter((r) => r.re.test(text));
  let agents = [...new Set(matched.map((r) => r.agent))];
  let category = matched[0]?.category ?? 'general';
  if (INSTRUCTION_LIKE.test(text)) flags.push('instruccion_en_el_mensaje');
  // Suplantación: nombra a una plataforma pero el remitente no es de su dominio.
  for (const [brand, domains] of Object.entries(PHISH_BRANDS)) {
    if (new RegExp('\\b' + brand + '\\b').test(text) && (!domain || !domains.some((d) => sameOrSub(domain, d)))) { flags.push('remitente_no_verificado'); break; }
  }
  if (flags.includes('instruccion_en_el_mensaje') || flags.includes('remitente_no_verificado')) { category = 'seguridad'; agents = ['vigia', ...agents.filter((a) => a !== 'vigia')]; }
  if (!agents.length) agents = ['central'];
  const priority = flags.length || URGENT.test(text) ? 'alta' : matched.length ? 'media' : 'baja';
  return {
    key: mailKey(m), received_at: m.date ? new Date(m.date).toISOString() : null, from_domain: domain, subject, snippet,
    category, owner: agents[0], agents: agents.filter((a) => Object.hasOwn(AGENTS, a)), priority, flags, supervisor: 'central', action: null, status: flags.length ? 'attention' : 'active',
  };
}

/** Clasifica un lote sin repetir: descarta lo ya registrado y los repetidos dentro del lote. */
export function triageBatch(messages, existingKeys = [], opts) {
  const seen = new Set(existingKeys); const fresh = []; let duplicates = 0;
  for (const m of Array.isArray(messages) ? messages : []) {
    const item = classifyMail(m, opts);
    if (seen.has(item.key)) { duplicates += 1; continue; }
    seen.add(item.key); fresh.push(item);
  }
  return { items: fresh, duplicates };
}

/** Resumen por profesional + resumen de CENTRAL (supervisión y priorización). */
export function digestByAgent(items) {
  const by = {};
  for (const it of items) for (const a of it.agents) (by[a] ??= []).push(it.key);
  const order = { alta: 0, media: 1, baja: 2 };
  const ranked = [...items].sort((x, y) => order[x.priority] - order[y.priority]);
  return { by_agent: by, central: { total: items.length, urgent: ranked.filter((i) => i.priority === 'alta').map((i) => i.key), suspicious: items.filter((i) => i.flags.length).map((i) => i.key) } };
}
