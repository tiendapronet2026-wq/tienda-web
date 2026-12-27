// Pruebas del núcleo genérico del selector (node --test selector-core.test.mjs). Sin dependencias de proyecto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uncoveredTargets, coverageOf, migrationObjects, onlyTouches, onlyAddsMigrationNames } from './selector-core.mjs';

const NOW = Date.parse('2026-12-23T12:00:00Z'), none = { specs: new Set() };
const ev = (sha, at, rec, over = {}) => ({ sha, at, node: 'v1', gates: { 'git-clean': { status: 'pass' }, g: { status: 'pass', ...rec } }, ...over });
const cov = (targets, evidences, changes) => uncoveredTargets({ targets, gate: 'g', evidences, node: 'v1', now: NOW, maxAgeMs: 7 * 86400000, invalidates: (s) => changes[s] ?? null });

test('acumula aprobaciones selectivas y no cuenta lo no ejecutado', () => {
  const A = ev('a', '2026-12-23T08:00:00Z', { cmd: 'npx playwright test tests/erp/x.spec.ts tests/erp/y.spec.ts:10 --project=m' });
  const B = ev('b', '2026-12-23T10:00:00Z', { cmd: 'npx playwright test tests/erp/z.spec.ts --project=m' });
  assert.deepEqual(cov(['tests/erp/x.spec.ts', 'tests/erp/y.spec.ts:10', 'tests/erp/z.spec.ts'], [B, A], { a: none, b: none }).missing, []);
  assert.deepEqual(cov(['tests/erp/w.spec.ts', 'tests/erp/y.spec.ts'], [A], { a: none }).missing, ['tests/erp/w.spec.ts', 'tests/erp/y.spec.ts']);
});
test('invalidación por especificación, transversal, no comparable, Node, vigencia, fallo y árbol sucio', () => {
  const base = { cmd: 'x tests/erp/x.spec.ts' }, T = ['tests/erp/x.spec.ts'];
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', base)], { a: { specs: new Set(T) } }).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', base)], { a: { all: true } }).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', base)], {}).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', base, { node: 'v0' })], { a: none }).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-10T08:00:00Z', base)], { a: none }).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', { ...base, status: 'fail' })], { a: none }).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', base, { gates: { 'git-clean': { status: 'fail' }, g: { status: 'pass', ...base } } })], { a: none }).missing, T);
  assert.deepEqual(cov(T, [ev('a', '2026-12-23T08:00:00Z', base)], { a: none }).missing, []);
});
test('cobertura: comando completo = todo; cubre/reused conservan el origen; parcial solo lo ejecutado', () => {
  assert.equal(coverageOf({ cmd: 'npx playwright test --project=m' }), 'ALL');
  assert.deepEqual(coverageOf({ cmd: 'x', parcial: ['apps/web/tests/erp/q.spec.ts'] }), ['tests/erp/q.spec.ts']);
  const r = cov(['tests/erp/q.spec.ts'], [ev('c', '2026-12-23T11:00:00Z', { cmd: 'x', cubre: ['tests/erp/q.spec.ts'], reused: { sha: 'o', at: '2026-12-22T09:00:00Z' } })], { o: none, c: { all: true } });
  assert.deepEqual(r.missing, []); assert.deepEqual(r.sources, [{ sha: 'o', at: '2026-12-22T09:00:00Z' }]);
});
test('objetos de migración, diff solo-del-módulo y lista de migraciones reescrita', () => {
  assert.deepEqual(migrationObjects('create table public.app_x (a int); -- create table fantasma\nalter table public.app_y add column z int'), ['app_x', 'app_y']);
  assert.ok(onlyTouches('+a gmail\n-b drive', /gmail|drive/) && !onlyTouches('+a gmail\n+otra', /gmail/) && !onlyTouches('', /x/));
  assert.ok(onlyAddsMigrationNames("-for (f of ['a'])\n+for (f of ['a', 'n1'])", ['n1']) && !onlyAddsMigrationNames("-for (f of ['a'])\n+for (f of ['b', 'n1'])", ['n1']));
});
