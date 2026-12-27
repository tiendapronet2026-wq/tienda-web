import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORMS, effectiveState, registerConnection, resolveTarget, revoke, inventory, createDedupe, publicationKey, matchIdentity, inboxThread, canReply } from '../../src/equipo/accounts.mjs';

const NOW = Date.parse('2026-12-19T15:00:00Z');   // 12:00 en Argentina
const base = (o = {}) => ({ internal_id: 'ig-1', platform: 'instagram', provider_account_id: '1784', company: 'la empresa', brand: 'la empresa', branches: ['b1'], agents: ['vale'], permissions: ['publish.draft'], ...o });
const live = (o = {}) => ({ ...registerConnection(base()).connection, adapter: true, has_credentials: true, credential_verified: true, last_check_ok: true, last_check_at: new Date(NOW - 3600000).toISOString(), expires_at: new Date(NOW + 60 * 86400000).toISOString(), ...o });

test('las veinte plataformas aprobadas están catalogadas', () => { assert.equal(Object.keys(PLATFORMS).length, 20); });
test('una tarjeta o un adaptador sin credenciales verificadas no es una integración operativa', () => {
  assert.equal(effectiveState(null), 'not_implemented');
  assert.equal(effectiveState({ platform: 'tiktok' }), 'not_implemented');
  assert.equal(effectiveState({ platform: 'tiktok', adapter: true }), 'adapter_only');
  assert.equal(effectiveState({ platform: 'tiktok', adapter: true, has_credentials: true }), 'pending_review');
  assert.equal(effectiveState(live(), NOW), 'operational');
  assert.equal(effectiveState(live({ last_check_at: new Date(NOW - 30 * 86400000).toISOString() }), NOW), 'pending_review');   // sin chequeo reciente
  assert.equal(effectiveState(live({ expires_at: new Date(NOW - 1).toISOString() }), NOW), 'expired');
  assert.equal(effectiveState(live({ expires_at: new Date(NOW + 3 * 86400000).toISOString() }), NOW), 'expiring');
  assert.equal(effectiveState(live({ last_check_ok: false }), NOW), 'error');
  assert.equal(effectiveState(live({ revoked_at: '2026-12-01T00:00:00Z' }), NOW), 'revoked');
});
test('alta: identidad estable, plataforma aprobada, sin credenciales en claro y sin duplicar la cuenta', () => {
  assert.equal(registerConnection(base({ platform: 'myspace' })).reason, 'plataforma_no_aprobada');
  assert.equal(registerConnection({ ...base(), access_token: 'x' }).reason, 'credencial_en_claro');
  assert.equal(registerConnection(base({ brand: undefined })).reason, 'falta_brand');
  const first = registerConnection(base()).connection;
  assert.equal(registerConnection(base(), [first]).reason, 'identificador_duplicado');
  assert.equal(registerConnection(base({ internal_id: 'ig-2' }), [first]).reason, 'cuenta_ya_conectada');
  assert.equal(registerConnection(base({ internal_id: 'ig-2', provider_account_id: '9999' }), [first]).ok, true);   // otra cuenta de la misma plataforma
});
test('acceso entre cuentas denegado: el destino es explícito y nada se hereda de otra cuenta', () => {
  const a = live(), b = live({ internal_id: 'ig-2', provider_account_id: '2000', agents: ['juli'], branches: ['b2'], permissions: ['ads.read'] });
  const all = [a, b];
  assert.equal(resolveTarget(all, { agent: 'vale', branch: 'b1', permission: 'publish.draft' }, NOW).reason, 'destino_no_especificado');
  assert.equal(resolveTarget(all, { connection: 'ig-9', agent: 'vale', branch: 'b1', permission: 'publish.draft' }, NOW).reason, 'cuenta_inexistente');
  assert.equal(resolveTarget(all, { connection: 'ig-1', agent: 'vale', branch: 'b1', permission: 'publish.draft' }, NOW).ok, true);
  assert.equal(resolveTarget(all, { connection: 'ig-2', agent: 'vale', branch: 'b1', permission: 'publish.draft' }, NOW).reason, 'profesional_no_autorizado_en_esta_cuenta');
  assert.equal(resolveTarget(all, { connection: 'ig-1', agent: 'vale', branch: 'b2', permission: 'publish.draft' }, NOW).reason, 'sucursal_fuera_de_alcance');
  assert.equal(resolveTarget(all, { connection: 'ig-1', agent: 'vale', branch: 'b1', permission: 'ads.read' }, NOW).reason, 'permiso_no_concedido');
  assert.equal(resolveTarget([{ ...a, credential_verified: false }], { connection: 'ig-1', agent: 'vale', branch: 'b1', permission: 'publish.draft' }, NOW).reason, 'cuenta_no_operativa');
});
test('revocación independiente: revocar una cuenta no toca las demás y deja historial', () => {
  const a = live(), b = live({ internal_id: 'ig-2', provider_account_id: '2000' });
  assert.equal(revoke([a, b], 'ig-1', {}).reason, 'sin_responsable');
  const r = revoke([a, b], 'ig-1', { by: 'dir', at: NOW });
  assert.equal(effectiveState(r.connections[0], NOW), 'revoked'); assert.equal(effectiveState(r.connections[1], NOW), 'operational');
  assert.equal(r.connections[0].history[0].event, 'revoked');
  assert.equal(resolveTarget(r.connections, { connection: 'ig-1', agent: 'vale', branch: 'b1', permission: 'publish.draft' }, NOW).reason, 'cuenta_no_operativa');
});
test('inventario honesto: estado efectivo, cuota desconocida y plataformas sin conexión', () => {
  const inv = inventory([live()], NOW);
  assert.equal(inv.connections[0].state, 'operational'); assert.equal(inv.connections[0].quota, 'desconocida');
  assert.equal(inv.without_connection.length, 19); assert.ok(inv.without_connection.includes('TikTok'));
});
test('webhooks y publicaciones duplicados se procesan una sola vez, por cuenta', () => {
  const d = createDedupe();
  assert.equal(d.once('ig-1', 'webhook', 'evt-1'), true); assert.equal(d.once('ig-1', 'webhook', 'evt-1'), false);
  assert.equal(d.once('ig-2', 'webhook', 'evt-1'), true);   // misma clave en otra cuenta no colisiona
  const k = publicationKey({ account: 'ig-1', content_hash: 'abc', scheduled_for: '2026-12-20T10:00' });
  assert.equal(d.once('ig-1', 'post', k), true); assert.equal(d.once('ig-1', 'post', k), false);
});
test('identidad ambigua: no se fusiona automáticamente', () => {
  const known = [{ id: 'c1', phones: ['+5492611111111'], emails: ['a@x.com'] }, { id: 'c2', phones: ['+5492622222222'], emails: ['b@x.com'] }];
  assert.deepEqual(matchIdentity(known, { phone: '+5492611111111' }), { match: 'single', customer: 'c1' });
  assert.deepEqual(matchIdentity(known, { phone: '+5492611111111', email: 'b@x.com' }), { match: 'ambiguous', candidates: ['c1', 'c2'], action: 'revision_humana' });
  assert.deepEqual(matchIdentity(known, { phone: '+54000' }), { match: 'none' });
});
test('bandeja: la conversación conserva su cuenta; responder exige consentimiento, horario y la misma cuenta', () => {
  assert.equal(inboxThread({ channel: 'whatsapp' }).reason, 'cuenta_o_canal_faltante');
  const t = inboxThread({ account: 'wa-1', channel: 'whatsapp', contact: { phone: '+549' }, branch: 'b1', now: NOW }).thread;
  assert.equal(t.owner, null); assert.equal(t.state, 'new');
  assert.equal(canReply(t, { consent: false, account: 'wa-1', now: NOW }).reason, 'sin_consentimiento');
  assert.equal(canReply(t, { consent: true, account: 'wa-2', now: NOW }).reason, 'cuenta_distinta_a_la_conversacion');
  assert.equal(canReply(t, { consent: true, account: 'wa-1', now: Date.parse('2026-12-19T03:00:00Z') }).reason, 'fuera_de_horario');   // 00:00 en Argentina
  assert.equal(canReply(t, { consent: true, account: 'wa-1', now: NOW }).ok, true);
});
