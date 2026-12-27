// Recargo por condición de pago: se muestra PRORRATEADO dentro del precio de cada producto (no como un renglón aparte).
// El descuento/beneficio sí se sigue mostrando discriminado. Solo cambia la presentación: la venta, sus cobros y su contabilidad no se tocan.
// Reparto exacto al centavo: proporcional al importe de cada línea, con el resto (método del mayor resto) para que la suma sea igual al recargo.
export type PricedLine = { quantity_milli: number; unit_price_cents: number; line_total_cents: number };

/** Recargo asignado a cada línea (centavos). La suma es exactamente `surcharge` y ninguna línea recibe un importe negativo. */
export function shareSurcharge(totals: number[], surcharge: number): number[] {
  const n = totals.length;
  if (!n || !Number.isFinite(surcharge) || surcharge <= 0) return totals.map(() => 0);
  const base = totals.reduce((a, b) => a + Math.max(0, b), 0);
  if (base <= 0) { const out = totals.map(() => 0); out[n - 1] = Math.round(surcharge); return out; }
  const raw = totals.map((t) => (Math.max(0, t) * surcharge) / base);
  const out = raw.map(Math.floor);
  let rest = Math.round(surcharge) - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % n, rest--) out[order[k].i]++;
  return out;
}

/** Líneas con el recargo incluido en su precio. Total de línea exacto; el precio unitario es el total de la línea dividido la cantidad (redondeado al centavo). */
export function lineWithSurcharge<T extends PricedLine>(lines: T[], surcharge: number): T[] {
  const share = shareSurcharge(lines.map((l) => Number(l.line_total_cents)), surcharge);
  return lines.map((l, i) => {
    const total = Number(l.line_total_cents) + share[i];
    const qty = Number(l.quantity_milli) / 1000;
    return share[i] ? { ...l, line_total_cents: total, unit_price_cents: qty > 0 ? Math.round(total / qty) : total } : l;
  });
}
