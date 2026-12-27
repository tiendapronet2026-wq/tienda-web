// Verificador del centro de conexiones: comprueba SOLO lo que se puede comprobar desde el Worker. Nunca devuelve valores de secretos.
export const PROVIDERS = ['meta', 'instagram', 'facebook', 'whatsapp', 'google', 'canva', 'workers_ai', 'supabase', 'cloudflare'] as const
export type Provider = (typeof PROVIDERS)[number]
export type ConnStatus = 'no_configurada' | 'pendiente' | 'verificada' | 'error'
export interface CheckResult { provider: Provider; status: ConnStatus; detail: string; missing: string[] }

export interface CheckEnv {
  SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string; SUPABASE_SERVICE_KEY?: string
  META_APP_SECRET?: string; WHATSAPP_VERIFY_TOKEN?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string
  AI?: unknown; ASSETS?: { fetch: (r: Request) => Promise<Response> }
}
export interface CheckDeps {
  env: CheckEnv; token: string; day: string
  fetch: typeof fetch
  /** Consulta el handler del webhook en proceso (path + query) sin pasar por la red. */
  webhook: (pathAndQuery: string) => Promise<{ status: number; text: string }>
  /** Renueva el token de Google si hay conexión guardada (opcional: sin esto no se puede comprobar). */
  googleToken?: () => Promise<{ token: string; scopes: string; email: string | null } | null>
}

const DEFAULT_CAP = 5000, MAX_CAP = 8000
const res = (provider: Provider, status: ConnStatus, detail: string, missing: string[] = []): CheckResult => ({ provider, status, detail, missing })

async function supabase(d: CheckDeps): Promise<CheckResult> {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = d.env
  if (!url || !key) return res('supabase', 'no_configurada', 'Faltan SUPABASE_URL o SUPABASE_ANON_KEY en el Worker.', ['Variables de Supabase del Worker'])
  try {
    const r = await d.fetch(`${url}/rest/v1/connections?select=provider&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${d.token}` } })
    return r.ok ? res('supabase', 'verificada', 'Consulta real a la base con tu sesión: respondió bien (RLS aplicada).') : res('supabase', 'error', `La base respondió HTTP ${r.status}.`)
  } catch { return res('supabase', 'error', 'No se pudo conectar con la base de datos.') }
}

async function cloudflare(d: CheckDeps): Promise<CheckResult> {
  if (!d.env.ASSETS) return res('cloudflare', 'error', 'El Worker responde, pero falta el binding de archivos estáticos (ASSETS).')
  try {
    const r = await d.env.ASSETS.fetch(new Request('https://assets.local/css/app.css'))
    return r.ok ? res('cloudflare', 'verificada', 'El Worker respondió esta verificación y el binding de archivos estáticos sirve contenido.') : res('cloudflare', 'error', `El binding de archivos respondió HTTP ${r.status}.`)
  } catch { return res('cloudflare', 'error', 'El Worker respondió, pero el binding de archivos falló.') }
}

async function workersAi(d: CheckDeps): Promise<CheckResult> {
  if (!d.env.AI) return res('workers_ai', 'no_configurada', 'No está el binding AI en el Worker. Santiago sigue funcionando en modo manual determinista.', ['Binding AI en la configuración del Worker'])
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } = d.env
  const h = { apikey: key ?? '', Authorization: `Bearer ${d.token}` }
  let cap = DEFAULT_CAP, capSrc = 'tope por defecto', used: number | null = null
  try {
    const c = await d.fetch(`${url}/rest/v1/asistente_config?select=daily_neuron_cap&limit=1`, { headers: h })
    const v = c.ok ? ((await c.json()) as { daily_neuron_cap?: number }[])[0]?.daily_neuron_cap : undefined
    if (typeof v === 'number' && v > 0) { cap = Math.min(v, MAX_CAP); capSrc = 'tope configurado' }
  } catch { /* se usa el tope por defecto */ }
  try {
    const u = await d.fetch(`${url}/rest/v1/asistente_usage?day=eq.${d.day}&select=neurons_est`, { headers: h })
    if (u.ok) used = ((await u.json()) as { neurons_est: number | null }[]).reduce((a, r) => a + (r.neurons_est ?? 0), 0)
  } catch { /* uso desconocido */ }
  const quota = used === null ? 'No se pudo leer el consumo del día.' : `Consumo estimado de hoy: ${used} de ${cap} neurons (${capSrc}).`
  return res('workers_ai', 'verificada', `Binding AI presente. ${quota} No se ejecutó una inferencia de prueba para no gastar cuota.`)
}

async function whatsapp(d: CheckDeps): Promise<CheckResult> {
  const missing = [['META_APP_SECRET', d.env.META_APP_SECRET], ['WHATSAPP_VERIFY_TOKEN', d.env.WHATSAPP_VERIFY_TOKEN], ['SUPABASE_SERVICE_KEY', d.env.SUPABASE_SERVICE_KEY]].filter(([, v]) => !v).map(([k]) => `Secreto ${k} en el Worker`)
  if (missing.length) return res('whatsapp', 'no_configurada', `Faltan secretos del Worker: ${missing.map(m => m.replace('Secreto ', '').replace(' en el Worker', '')).join(', ')}.`, missing)
  const ext = ['Webhook configurado y verificado en el panel de Meta', 'Número validado y método de pago de Meta para enviar mensajes']
  try {
    const r = await d.webhook(`/?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(d.env.WHATSAPP_VERIFY_TOKEN!)}&hub.challenge=app-check`)
    if (r.status !== 200 || r.text !== 'app-check') return res('whatsapp', 'error', `Los secretos están cargados, pero el webhook no respondió bien a la verificación (HTTP ${r.status}).`)
  } catch { return res('whatsapp', 'error', 'Los secretos están cargados, pero el webhook falló al verificarlo.') }
  return res('whatsapp', 'pendiente', 'Lado del Worker listo: secretos cargados y el webhook responde a la verificación. No se comprobó nada del lado de Meta.', ext)
}

async function googleCheck(d: CheckDeps): Promise<CheckResult> {
  if (!d.env.GOOGLE_CLIENT_ID || !d.env.GOOGLE_CLIENT_SECRET) return res('google', 'no_configurada', 'Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el Worker.', ['Cliente OAuth de Google en el Worker'])
  const t = d.googleToken ? await d.googleToken().catch(() => null) : null
  if (!t) return res('google', 'pendiente', 'Cliente OAuth cargado; falta autorizar la cuenta de LA EMPRESA con el botón Conectar (o el permiso fue revocado).', ['Autorizar la cuenta de Google de LA EMPRESA'])
  const r = await d.fetch(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(t.token)}`).catch(() => null)
  return r?.ok ? res('google', 'verificada', `Token renovado y válido para ${t.email ?? 'la cuenta conectada'}. Permisos concedidos: ${t.scopes.split(' ').filter(x => x.includes('googleapis')).map(x => x.split('/').pop()).join(', ') || 'básicos'}.`) : res('google', 'error', 'Google no validó el token renovado.')
}

const NEEDS_OAUTH = 'Falta autorizar con el flujo OAuth oficial; no se guarda ningún token en el repositorio.'
function simple(p: Provider, d: CheckDeps): CheckResult {
  if (p === 'meta') return d.env.META_APP_SECRET
    ? res(p, 'pendiente', `Hay un secreto de app de Meta cargado, pero no se comprobó la app ni sus permisos. ${NEEDS_OAUTH}`, ['App de Meta con permisos aprobados'])
    : res(p, 'no_configurada', `Sin app de Meta cargada. ${NEEDS_OAUTH}`, ['App de Meta con permisos aprobados'])
  if (p === 'instagram') return res(p, 'no_configurada', `Depende de Meta: cuenta profesional vinculada a una página. ${NEEDS_OAUTH}`, ['Cuenta profesional de Instagram vinculada a una página', 'App de Meta'])
  if (p === 'facebook') return res(p, 'no_configurada', `Depende de Meta: página de Facebook de LA EMPRESA. ${NEEDS_OAUTH}`, ['Página de Facebook', 'App de Meta'])
  return res('canva', 'no_configurada', `Sin autorización de Canva. ${NEEDS_OAUTH}`, ['Cuenta de Canva y app de integración'])
}

export async function checkConnection(p: Provider, d: CheckDeps): Promise<CheckResult> {
  if (p === 'supabase') return supabase(d)
  if (p === 'cloudflare') return cloudflare(d)
  if (p === 'workers_ai') return workersAi(d)
  if (p === 'whatsapp') return whatsapp(d)
  if (p === 'google') return googleCheck(d)
  return simple(p, d)
}
