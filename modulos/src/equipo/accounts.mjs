// Arquitectura multicuenta y multicanal (reglas MUL-001…015). Puro y sin red: registro de conexiones, aislamiento entre cuentas, destino explícito,
// revocación independiente, anti-duplicados (webhooks y publicaciones) y bandeja omnicanal sin fusión ambigua de identidades.
// Una plataforma NO figura como operativa por tener un adaptador o una tarjeta: exige credencial verificada, permisos concedidos y chequeo reciente.

export const PLATFORMS = Object.freeze({
  facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', whatsapp_business: 'WhatsApp Business', youtube: 'YouTube', linkedin: 'LinkedIn', threads: 'Threads',
  google_drive: 'Google Drive', gmail: 'Gmail', google_calendar: 'Google Calendar', google_sheets: 'Google Sheets', google_docs: 'Google Docs', google_business_profile: 'Google Business Profile',
  google_analytics: 'Google Analytics', google_search_console: 'Google Search Console', google_merchant_center: 'Google Merchant Center', google_ads: 'Google Ads', meta_ads: 'Meta Ads',
  mercado_libre: 'Mercado Libre', mercado_pago: 'Mercado Pago',
});
/** Estados reales. Solo `operational` permite operar; el resto explica por qué no. */
export const STATES = Object.freeze(['not_implemented', 'adapter_only', 'pending_credentials', 'pending_review', 'operational', 'expiring', 'expired', 'error', 'revoked']);
const STALE_CHECK_MS = 7 * 86400000;
const fail = (reason, extra = {}) => ({ ok: false, reason, ...extra });

/** Estado efectivo de una conexión a partir de hechos verificables (no de lo que afirme una tarjeta). */
export function effectiveState(c, now = Date.now()) {
  if (!c || !Object.hasOwn(PLATFORMS, c.platform)) return 'not_implemented';
  if (c.revoked_at) return 'revoked';
  if (!c.adapter) return 'not_implemented';
  if (!c.credential_verified) return c.adapter ? (c.has_credentials ? 'pending_review' : 'adapter_only') : 'pending_credentials';
  if (c.expires_at && Date.parse(c.expires_at) <= now) return 'expired';
  if (c.last_check_ok === false) return 'error';
  if (!c.last_check_at || now - Date.parse(c.last_check_at) > STALE_CHECK_MS) return 'pending_review';   // sin chequeo reciente no se afirma «operativa»
  if (c.expires_at && Date.parse(c.expires_at) - now < 7 * 86400000) return 'expiring';
  return 'operational';
}

/** Alta de una conexión con identidad propia, alcance (empresa, marca, sucursal) y profesionales autorizados. Nunca guarda credenciales en claro. */
export function registerConnection(input, existing = []) {
  for (const k of ['internal_id', 'platform', 'provider_account_id', 'company', 'brand', 'branches', 'agents', 'permissions']) if (input[k] === undefined || input[k] === null || input[k] === '') return fail(`falta_${k}`);
  if (!Object.hasOwn(PLATFORMS, input.platform)) return fail('plataforma_no_aprobada');
  if ('token' in input || 'secret' in input || 'password' in input || 'access_token' in input) return fail('credencial_en_claro');
  if (existing.some((c) => c.internal_id === input.internal_id)) return fail('identificador_duplicado');
  if (existing.some((c) => c.platform === input.platform && c.provider_account_id === input.provider_account_id && !c.revoked_at)) return fail('cuenta_ya_conectada');
  if (!Array.isArray(input.branches) || !Array.isArray(input.agents) || !Array.isArray(input.permissions)) return fail('alcance_invalido');
  return { ok: true, connection: { ...input, branches: [...input.branches], agents: [...input.agents], permissions: [...input.permissions], credential_verified: false, has_credentials: false, revoked_at: null, history: [] } };
}

/** Resuelve el destino de una operación. La cuenta es SIEMPRE explícita; ni el agente ni la sucursal ni el permiso se heredan de otra cuenta. */
export function resolveTarget(connections, { connection, agent, branch, permission }, now = Date.now()) {
  if (!connection) return fail('destino_no_especificado');
  const c = connections.find((x) => x.internal_id === connection);
  if (!c) return fail('cuenta_inexistente');
  const state = effectiveState(c, now);
  if (state !== 'operational' && state !== 'expiring') return fail('cuenta_no_operativa', { state });
  if (!c.agents.includes(agent)) return fail('profesional_no_autorizado_en_esta_cuenta');
  if (!c.branches.includes(branch)) return fail('sucursal_fuera_de_alcance');
  if (!c.permissions.includes(permission)) return fail('permiso_no_concedido');
  return { ok: true, connection: { internal_id: c.internal_id, platform: c.platform, provider_account_id: c.provider_account_id } };
}

/** Revocación independiente: afecta solo a esa conexión; las demás de la misma plataforma o proveedor siguen intactas. */
export function revoke(connections, internal_id, { by, at = Date.now() } = {}) {
  if (!by) return fail('sin_responsable');
  if (!connections.some((c) => c.internal_id === internal_id)) return fail('cuenta_inexistente');
  return { ok: true, connections: connections.map((c) => (c.internal_id === internal_id ? { ...c, revoked_at: new Date(at).toISOString(), history: [...c.history, { at: new Date(at).toISOString(), event: 'revoked', by }] } : c)) };
}

/** Inventario honesto: cada conexión con su estado efectivo y las plataformas aprobadas todavía sin ninguna conexión. */
export function inventory(connections, now = Date.now()) {
  const rows = connections.map((c) => ({ internal_id: c.internal_id, platform: PLATFORMS[c.platform] ?? c.platform, state: effectiveState(c, now), expires_at: c.expires_at ?? null, quota: c.quota ?? 'desconocida' }));
  const connected = new Set(connections.map((c) => c.platform));
  return { connections: rows, without_connection: Object.keys(PLATFORMS).filter((p) => !connected.has(p)).map((p) => PLATFORMS[p]) };
}

/** Anti-duplicados: un webhook o una publicación se procesa una sola vez por (cuenta, tipo, id externo / huella de contenido). */
export function createDedupe() {
  const seen = new Set();
  return { once(account, kind, key) { const k = `${account}|${kind}|${key}`; if (seen.has(k)) return false; seen.add(k); return true; }, size: () => seen.size };
}
export const publicationKey = ({ account, content_hash, scheduled_for }) => `${account}|${content_hash}|${scheduled_for}`;

/** Bandeja omnicanal: conserva cuenta, canal, cliente, sucursal, responsable, estado e historial. Las identidades ambiguas NO se fusionan solas. */
export function matchIdentity(known, contact) {
  const byPhone = contact.phone ? known.filter((k) => k.phones?.includes(contact.phone)) : [];
  const byEmail = contact.email ? known.filter((k) => k.emails?.includes(contact.email)) : [];
  const ids = new Set([...byPhone, ...byEmail].map((k) => k.id));
  if (ids.size === 0) return { match: 'none' };
  if (ids.size === 1) return { match: 'single', customer: [...ids][0] };
  return { match: 'ambiguous', candidates: [...ids].sort(), action: 'revision_humana' };
}
export function inboxThread({ account, channel, contact, branch, now = Date.now() }) {
  if (!account || !channel) return fail('cuenta_o_canal_faltante');
  return { ok: true, thread: { account, channel, contact, branch: branch ?? null, owner: null, state: 'new', opened_at: new Date(now).toISOString(), history: [] } };
}
/** Un envío exige consentimiento y horario permitido (hora de Argentina) y se hace por la misma cuenta por la que entró la conversación. */
export function canReply(thread, { consent, now = Date.now(), account }) {
  if (!consent) return fail('sin_consentimiento');
  if (account !== thread.account) return fail('cuenta_distinta_a_la_conversacion');
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' }).format(now));
  if (hour < 8 || hour >= 21) return fail('fuera_de_horario');
  return { ok: true };
}
