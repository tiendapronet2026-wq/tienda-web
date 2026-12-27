// Centro de Inteligencia Financiera (Victoria): cálculo puro de márgenes. Nunca inventa un costo: lo que falta se informa como no calculable.
// Importes en centavos enteros. No mueve fondos, no emite ni modifica comprobantes: solo calcula sobre los datos que se le dan.

const isMoney = (v) => Number.isInteger(v) && v >= 0 && v <= 100_000_000_000;
const missing = (field) => ({ value: null, reason: `falta_${field}` });
const pct = (num, den) => (den > 0 ? Math.round((num / den) * 10000) / 100 : null);

/**
 * Simulador comercial por unidad.
 *  - Margen bruto = precio neto de IVA − costo de mercadería.
 *  - Margen de contribución = margen bruto − costos variables por unidad (comisiones, flete, embalaje, financiación).
 *  - Utilidad neta = contribución − costos fijos imputados por unidad (solo si se informan).
 * Cada nivel se calcula únicamente si TODOS sus datos fueron informados; si no, queda `null` con el motivo.
 */
export function simulate({ price_cents, vat_rate, price_includes_vat = true, unit_cost_cents, variable_cents, fixed_cents, quantity = 1 } = {}) {
  const out = { quantity, gross: missing('precio'), contribution: missing('costos_variables'), net: missing('costos_fijos'), warnings: [] };
  if (!isMoney(price_cents)) return out;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) return { ...out, gross: missing('cantidad'), contribution: missing('cantidad'), net: missing('cantidad') };
  if (price_includes_vat && !(typeof vat_rate === 'number' && vat_rate >= 0 && vat_rate <= 0.5)) return { ...out, gross: missing('iva'), contribution: missing('iva'), net: missing('iva') };
  const net_price = price_includes_vat ? Math.round(price_cents / (1 + vat_rate)) : price_cents;
  out.net_price_cents = net_price;
  if (!isMoney(unit_cost_cents)) return { ...out, gross: missing('costo_de_mercaderia'), contribution: missing('costo_de_mercaderia'), net: missing('costo_de_mercaderia') };
  const gross = net_price - unit_cost_cents;
  out.gross = { value: gross * quantity, pct: pct(gross, net_price), reason: null };
  if (gross < 0) out.warnings.push('venta_bajo_costo');
  if (!isMoney(variable_cents)) { out.contribution = missing('costos_variables'); out.net = missing('costos_variables'); return out; }
  const contribution = gross - variable_cents;
  out.contribution = { value: contribution * quantity, pct: pct(contribution, net_price), reason: null };
  if (contribution < 0) out.warnings.push('contribucion_negativa');
  if (!isMoney(fixed_cents)) { out.net = missing('costos_fijos'); return out; }
  const net = contribution - fixed_cents;
  out.net = { value: net * quantity, pct: pct(net, net_price), reason: null };
  if (net < 0) out.warnings.push('utilidad_negativa');
  return out;
}

/** Precio mínimo para alcanzar un margen bruto objetivo sobre el precio neto; no calculable sin costo. */
export function minPriceForMargin({ unit_cost_cents, target_pct, vat_rate }) {
  if (!isMoney(unit_cost_cents)) return missing('costo_de_mercaderia');
  if (!(typeof target_pct === 'number' && target_pct >= 0 && target_pct < 95)) return missing('margen_objetivo');
  if (!(typeof vat_rate === 'number' && vat_rate >= 0 && vat_rate <= 0.5)) return missing('iva');
  const net = unit_cost_cents / (1 - target_pct / 100);
  return { value: Math.ceil(net * (1 + vat_rate)), net_cents: Math.ceil(net), reason: null };
}

/** Resumen de ventas confirmadas: una venta no es una cobranza ni una utilidad. Sin datos, no se infiere nada. */
export function salesSummary(sales) {
  if (!Array.isArray(sales)) return { available: false, reason: 'sin_datos_de_ventas' };
  const rows = sales.filter((s) => isMoney(s?.total_cents));
  const total = rows.reduce((s, r) => s + r.total_cents, 0);
  return { available: true, count: rows.length, total_cents: total, average_cents: rows.length ? Math.round(total / rows.length) : null, collected: { value: null, reason: 'cobranzas_sin_fuente_conectada' }, profit: { value: null, reason: 'costos_no_verificados' } };
}

/** Importes ocultos por defecto: devuelve el texto a mostrar según el estado de visibilidad. */
export function maskMoney(cents, visible) {
  if (!Number.isInteger(cents)) return 'desconocido';
  if (!visible) return '••••';
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(cents / 100);
}
