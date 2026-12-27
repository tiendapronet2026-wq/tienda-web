// Importes: SIEMPRE en centavos (enteros). Nunca decimales de punto flotante.

/** "1.234,56" | "1234,56" | "1234.56" | "1234" -> centavos; null si es inválido (más de 2 decimales, negativo, vacío). */
export function parseMoney(input: string): number | null {
  let s = input.replace(/[\s$]/g, '');
  if (!s || /[^0-9.,]/.test(s)) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');   // 1.500 = mil quinientos (formato argentino)
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
  return Number.isSafeInteger(cents) && cents <= 100_000_000_000 ? cents : null;
}

export const centsToInput = (c: number) => `${Math.trunc(c / 100)},${String(c % 100).padStart(2, '0')}`;

/** Cantidad con hasta 3 decimales ("1,5" -> 1500 milésimas); null si es inválida o no es positiva. */
export function parseQty(input: string): number | null {
  const m = /^(\d+)(?:[.,](\d{1,3}))?$/.exec(input.trim());
  if (!m) return null;
  const milli = Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0') || '0');
  return milli > 0 && milli <= 1_000_000_000 ? milli : null;
}
export const fmtQty = (milli: number) => (milli / 1000).toLocaleString('es-AR', { maximumFractionDigits: 3 });

/** Porcentaje a puntos básicos ("12,5" -> 1250); 0..100 con hasta 2 decimales; null si es inválido. */
export function parsePercentBp(input: string): number | null {
  const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0');
  return bp >= 0 && bp <= 10000 ? bp : null;
}
export const bpToPercent = (bp: number) => (bp / 100).toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** Mismo cálculo que la base (centavos, redondeo comercial): bruto = cantidad × precio; menos descuento en puntos básicos. */
export function lineTotal(qtyMilli: number, unitCents: number, discountBp: number): number {
  const gross = (BigInt(qtyMilli) * BigInt(unitCents) + 500n) / 1000n;
  return Number(gross - (gross * BigInt(discountBp) + 5000n) / 10000n);
}
export const sumLines = (lines: { quantity_milli: number; unit_price_cents: number; discount_bp: number }[]) =>
  lines.reduce((acc, l) => acc + lineTotal(l.quantity_milli, l.unit_price_cents, l.discount_bp), 0);
/** Seña requerida según la configuración (igual que la base). */
export function depositRequired(kind: 'none' | 'percent' | 'amount', value: number | null, totalCents: number): number {
  if (kind === 'percent') return Number((BigInt(totalCents) * BigInt(value ?? 0) + 5000n) / 10000n);
  if (kind === 'amount') return value ?? 0;
  return 0;
}
