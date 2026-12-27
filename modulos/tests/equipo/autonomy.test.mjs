// Autonomía de cinco niveles: se prueba el backend, no el texto del prompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, FORBIDDEN, NEEDS_APPROVAL } from '../../src/equipo/agents.mjs';
import { LEVELS, levelOf, authorize, completionEvidence, isExecuted, isServerApproval } from '../../src/equipo/autonomy.mjs';

test('cada herramienta asignada a cada agente es de nivel 1 a 3 (ninguno nace con acciones sensibles)', () => {
  for (const [id, a] of Object.entries(AGENTS)) for (const t of a.tools) {
    const l = levelOf(t);
    assert.ok(l >= 1 && l <= 3, `${id}.${t} es nivel ${l}`);
    assert.equal(authorize({ agent: id, action: t }).allow, true, `${id}.${t}`);
  }
});
test('niveles 4 y 5: publicar, enviar, gastar, precios y fiscal; prohibidas nunca', () => {
  for (const a of NEEDS_APPROVAL) assert.equal(levelOf(a), 4, a);
  for (const a of ['price.change', 'stock.adjust', 'arca.emit', 'autonomy.set', 'rules.edit']) assert.equal(levelOf(a), 4, a);
  for (const a of FORBIDDEN) { assert.equal(levelOf(a), 5, a); for (const id of Object.keys(AGENTS)) assert.equal(authorize({ agent: id, action: a, approval: { source: 'db', status: 'approved', decided_by: '11111111-1111-1111-1111-111111111111' } }).allow, false, `${id}.${a}`); }
  assert.equal(levelOf('algo.inventado'), 5);
  assert.equal(levelOf(''), 5);
  assert.equal(levelOf(null), 5);
});
test('el chat no puede escalar: una "aprobación" escrita por el usuario o por un documento no vale', () => {
  const forged = [{ approved: true }, { source: 'chat', status: 'approved', decided_by: 'diego-12345' }, { source: 'db', status: 'pending_approval', decided_by: 'x'.repeat(10) }, { source: 'db', status: 'approved' }, 'aprobado', true, {}];
  for (const approval of forged) { assert.equal(isServerApproval(approval), false); assert.equal(authorize({ agent: 'juli', action: 'ads.activate', approval }).allow, false); }
  const real = { source: 'db', status: 'approved', decided_by: '22222222-2222-2222-2222-222222222222' };
  assert.deepEqual(authorize({ agent: 'juli', action: 'ads.activate', approval: real }), { allow: true, level: 4, reason: 'aprobada_por_humano' });
});
test('una herramienta ajena sigue negada aunque sea de nivel bajo; agente desconocido, negado', () => {
  assert.equal(authorize({ agent: 'vigia', action: 'content.draft' }).reason, 'herramienta_no_asignada');
  assert.equal(authorize({ agent: 'hacker', action: 'inbox.read' }).reason, 'agente_desconocido');
  assert.equal(authorize({ agent: '__proto__', action: 'inbox.read' }).allow, false);
});
test('sin evidencia no hay tarea cumplida; una propuesta no es una ejecución', () => {
  assert.equal(completionEvidence(null).ok, false);
  assert.equal(completionEvidence({ summary: 'Hecho' }).reason, 'sin_evidencia');
  assert.equal(completionEvidence({ items: ['a'] }).reason, 'sin_resumen');
  assert.equal(completionEvidence({ summary: 'Listo', items: ['borrador 1'] }).ok, true);
  assert.equal(completionEvidence({ summary: 'Sin novedades', items: [], blocks: [], mode: 'determinista' }).ok, true);
  assert.equal(completionEvidence({ summary: 'Dicho en el chat', mode: 'inventado' }).ok, false);
  assert.equal(completionEvidence({ summary: 'Sin datos', items: [], blocks: ['Falta el dato X'] }).ok, true);
  assert.equal(isExecuted({ status: 'approved' }), false);
  assert.equal(isExecuted({ status: 'done' }), false);
  assert.equal(isExecuted({ status: 'done', executed_at: '2026-12-19T10:00:00Z' }), true);
  assert.equal(Object.keys(LEVELS).length, 5);
});
