import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { checkConnection } from '../../src/negocio/connections-check.ts'

const json = (b, status = 200) => new Response(JSON.stringify(b), { status })
const deps = (o = {}) => ({
  env: { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'k', ...o.env }, token: 'jwt', day: '2026-12-11',
  fetch: o.fetch ?? (async () => json([])), webhook: o.webhook ?? (async () => ({ status: 200, text: 'app-check' }))
})

test('supabase: verificada solo si la consulta real responde', async () => {
  assert.equal((await checkConnection('supabase', deps())).status, 'verificada')
  assert.equal((await checkConnection('supabase', deps({ fetch: async () => json({}, 401) }))).status, 'error')
  assert.equal((await checkConnection('supabase', deps({ fetch: async () => { throw new Error('x') } }))).status, 'error')
  assert.equal((await checkConnection('supabase', deps({ env: { SUPABASE_URL: '' } }))).status, 'no_configurada')
})

test('workers_ai: sin binding no_configurada; con binding informa cuota y tope', async () => {
  assert.equal((await checkConnection('workers_ai', deps())).status, 'no_configurada')
  const fetch = async u => String(u).includes('asistente_usage') ? json([{ neurons_est: 100 }, { neurons_est: 50 }]) : json([{ daily_neuron_cap: 99999 }])
  const r = await checkConnection('workers_ai', deps({ env: { AI: {} }, fetch }))
  assert.equal(r.status, 'verificada')
  assert.match(r.detail, /150 de 8000/) // el tope nunca supera 8000
})

test('whatsapp: faltan secretos, webhook roto y listo del lado del Worker sin exponer valores', async () => {
  const full = { META_APP_SECRET: 'sec-123', WHATSAPP_VERIFY_TOKEN: 'tok-456', SUPABASE_SERVICE_KEY: 'svc-789' }
  const a = await checkConnection('whatsapp', deps({ env: { META_APP_SECRET: 'sec-123' } }))
  assert.equal(a.status, 'no_configurada'); assert.match(a.detail, /WHATSAPP_VERIFY_TOKEN/)
  assert.equal((await checkConnection('whatsapp', deps({ env: full, webhook: async () => ({ status: 403, text: 'Prohibido' }) }))).status, 'error')
  const ok = await checkConnection('whatsapp', deps({ env: full }))
  assert.equal(ok.status, 'pendiente'); assert.ok(ok.missing.length > 0)
  for (const r of [a, ok]) assert.doesNotMatch(JSON.stringify(r), /sec-123|tok-456|svc-789/)
})

test('cloudflare: depende del binding de assets', async () => {
  assert.equal((await checkConnection('cloudflare', deps())).status, 'error')
  const ASSETS = { fetch: async () => new Response('css') }
  assert.equal((await checkConnection('cloudflare', deps({ env: { ASSETS } }))).status, 'verificada')
})

test('meta/instagram/facebook/google/canva nunca figuran como verificadas', async () => {
  for (const p of ['meta', 'instagram', 'facebook', 'google', 'canva']) {
    const r = await checkConnection(p, deps({ env: { META_APP_SECRET: 's' } }))
    assert.notEqual(r.status, 'verificada'); assert.ok(r.missing.length > 0)
  }
})
