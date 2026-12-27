import test from 'node:test';
import assert from 'node:assert/strict';
import { maskMoney, minPriceForMargin, salesSummary, simulate } from '../../src/equipo/finance.mjs';

const base = { price_cents: 12100000, vat_rate: 0.21, unit_cost_cents: 7000000, variable_cents: 500000, fixed_cents: 300000 };

test('margen bruto, contribución y utilidad neta son tres números distintos y se calculan sobre el precio sin IVA', () => {
  const r = simulate(base);
  assert.equal(r.net_price_cents, 10000000);
  assert.deepEqual([r.gross.value, r.gross.pct], [3000000, 30]);
  assert.deepEqual([r.contribution.value, r.contribution.pct], [2500000, 25]);
  assert.deepEqual([r.net.value, r.net.pct], [2200000, 22]);
  assert.equal(simulate({ ...base, quantity: 4 }).net.value, 8800000);
});

test('no inventa costos: lo que falta queda sin calcular y dice qué falta', () => {
  assert.deepEqual(simulate({ ...base, unit_cost_cents: undefined }).gross, { value: null, reason: 'falta_costo_de_mercaderia' });
  const sinVar = simulate({ ...base, variable_cents: undefined });
  assert.equal(sinVar.gross.value, 3000000); assert.equal(sinVar.contribution.value, null); assert.equal(sinVar.net.value, null);
  const sinFijos = simulate({ ...base, fixed_cents: undefined });
  assert.equal(sinFijos.contribution.value, 2500000); assert.deepEqual(sinFijos.net, { value: null, reason: 'falta_costos_fijos' });
  assert.equal(simulate({ ...base, vat_rate: undefined }).gross.reason, 'falta_iva');
  assert.equal(simulate({}).gross.reason, 'falta_precio');
  assert.equal(simulate({ ...base, unit_cost_cents: -5 }).gross.value, null);              // un costo negativo no se acepta
  assert.equal(simulate({ ...base, quantity: 0 }).gross.reason, 'falta_cantidad');
});

test('avisa venta bajo costo, contribución y utilidad negativas', () => {
  assert.ok(simulate({ ...base, unit_cost_cents: 11000000 }).warnings.includes('venta_bajo_costo'));
  assert.ok(simulate({ ...base, variable_cents: 4000000 }).warnings.includes('contribucion_negativa'));
  assert.ok(simulate({ ...base, fixed_cents: 5000000 }).warnings.includes('utilidad_negativa'));
});

test('precio mínimo para un margen objetivo; sin costo no se estima', () => {
  const r = minPriceForMargin({ unit_cost_cents: 7000000, target_pct: 30, vat_rate: 0.21 });
  assert.equal(r.net_cents, 10000000); assert.equal(r.value, 12100000);
  assert.equal(minPriceForMargin({ target_pct: 30, vat_rate: 0.21 }).value, null);
  assert.equal(minPriceForMargin({ unit_cost_cents: 100, target_pct: 99, vat_rate: 0.21 }).reason, 'falta_margen_objetivo');
});

test('ventas: una venta no es una cobranza ni una utilidad; sin datos no se infiere nada', () => {
  assert.deepEqual(salesSummary(undefined), { available: false, reason: 'sin_datos_de_ventas' });
  const s = salesSummary([{ total_cents: 100000 }, { total_cents: 300000 }, { total_cents: 'x' }]);
  assert.deepEqual([s.count, s.total_cents, s.average_cents], [2, 400000, 200000]);
  assert.equal(s.collected.value, null); assert.equal(s.profit.value, null);
});

test('los importes están ocultos por defecto y un dato desconocido nunca se muestra como cero', () => {
  assert.equal(maskMoney(150000, false), '••••');
  assert.match(maskMoney(150000, true), /1\.500/);
  assert.equal(maskMoney(null, true), 'desconocido');
  assert.equal(maskMoney(undefined, false), 'desconocido');
});
