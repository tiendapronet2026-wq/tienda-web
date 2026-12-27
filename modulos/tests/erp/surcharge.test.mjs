// Recargo por condición de pago prorrateado en los productos (exacto al centavo); el descuento no pasa por acá.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shareSurcharge, lineWithSurcharge } from '../../src/erp/surcharge.ts';

const sum = (a) => a.reduce((x, y) => x + y, 0);
test('el reparto suma exactamente el recargo y es proporcional al importe de cada producto', () => {
  assert.deepEqual(shareSurcharge([10000000, 5000000], 2250000), [1500000, 750000]);   // $100.000 y $50.000 con 15 % → $15.000 y $7.500
  for (const [t, s] of [[[3333333, 3333333, 3333334], 1000001], [[1, 1, 1], 100], [[999999, 1], 7], [[500, 500], 1], [[10000000], 1234567]]) {
    const r = shareSurcharge(t, s); assert.equal(sum(r), s); assert.ok(r.every((x) => x >= 0 && Number.isInteger(x)));
  }
});
test('sin recargo (0 o descuento) no cambia ninguna línea', () => {
  const l = [{ quantity_milli: 1000, unit_price_cents: 100, line_total_cents: 100 }];
  assert.deepEqual(shareSurcharge([100], 0), [0]); assert.deepEqual(shareSurcharge([100], -500), [0]); assert.equal(lineWithSurcharge(l, 0)[0], l[0]);
});
test('las líneas con recargo suman el total a cobrar y el precio unitario ya lo incluye', () => {
  const lines = [{ quantity_milli: 4000, unit_price_cents: 2500000, line_total_cents: 10000000 }, { quantity_milli: 1000, unit_price_cents: 5000000, line_total_cents: 5000000 }];
  const out = lineWithSurcharge(lines, 2250000);
  assert.equal(sum(out.map((x) => x.line_total_cents)), 15000000 + 2250000);
  assert.deepEqual(out.map((x) => x.unit_price_cents), [2875000, 5750000]);
  assert.deepEqual(lines.map((x) => x.line_total_cents), [10000000, 5000000]);   // no muta el original
});
test('cantidades con decimales: el total de línea es exacto aunque el unitario se redondee', () => {
  const out = lineWithSurcharge([{ quantity_milli: 3000, unit_price_cents: 3333333, line_total_cents: 9999999 }], 1);
  assert.equal(out[0].line_total_cents, 10000000);
});
