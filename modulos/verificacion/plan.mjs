// la empresa · plan de verificación (E-016): dado un cambio, qué compuertas se ejecutan, cuáles se reutilizan y cuáles no corresponden. Puro y sin red: NO ejecuta ninguna prueba.
// Usa las MISMAS funciones que decide `verify` (gateAffected, mapa de dependencias de db, selección de especificaciones del ERP): lo que el plan dice es lo que verify hará.
export const ALWAYS = ['release-tests', 'historial-migraciones', 'gitleaks-arbol', 'gitleaks-historial', 'npm-audit', 'osv-scanner', 'semgrep', 'install'];
const ERP = ['erp-mobile', 'erp-tablet', 'erp-desktop'];

export function median(xs) {
  const a = xs.filter((x) => Number.isFinite(x) && x > 0).sort((x, y) => x - y);
  return a.length ? a[Math.floor((a.length - 1) / 2)] : 0;
}

/** Segundos típicos de cada compuerta: mediana de las ejecuciones reales (no reutilizadas) registradas en las evidencias aprobadas. */
export function secondsTable(evidences) {
  const by = {};
  for (const e of evidences) for (const [g, r] of Object.entries(e?.gates ?? {})) if (r?.status === 'pass' && !r.reused && r.seconds > 0) (by[g] ??= []).push(r.seconds);
  return Object.fromEntries(Object.entries(by).map(([g, xs]) => [g, median(xs)]));
}

/**
 * @param {object} p
 * @param {string[]} p.changed archivos cambiados desde la última aprobación
 * @param {(gate:string,file:string)=>boolean} p.gateAffected
 * @param {(files:string[],added:Set<string>,gate:string)=>string[]|null} p.dbSelect  null = no se puede decidir (toda la compuerta)
 * @param {(files:string[],names:string[],ctx:object)=>{all?:boolean,specs?:string[],modules?:string[],because?:string}} p.specsForChanges
 * @param {() => number} [p.dbTotal] cantidad de pruebas de la compuerta db (para estimar la fracción)
 * @param {string[]} p.specNames
 * @param {object} p.ctx contexto de specsForChanges (diffOf, added, readFile, grep)
 * @param {Record<string,number>} p.seconds
 * @param {string[]} p.reusable compuertas reutilizables
 * @param {(f:string)=>boolean} p.layoutCritical
 * @param {(f:string)=>boolean} p.moduleScoped
 */
export function planGates({ changed, gateAffected, dbSelect, dbTotal = () => 0, specsForChanges, specNames, ctx = {}, seconds = {}, reusable, layoutCritical = () => false, moduleScoped = () => false }) {
  const rows = [];
  const add = (gate, accion, razon, segundos = 0) => rows.push({ gate, accion, razon, segundos: Math.round(segundos) });
  for (const g of ALWAYS) add(g, 'siempre', 'seguridad o estado: se ejecuta siempre (rápida)', seconds[g] ?? 0);
  if (!changed.length) { for (const g of reusable) add(g, 'reutiliza', 'sin cambios desde la última aprobación'); return rows; }
  for (const g of reusable.filter((x) => !ERP.includes(x))) {
    const hit = changed.filter((f) => gateAffected(g, f));
    if (!hit.length) { add(g, 'reutiliza', 'ningún archivo cambiado puede alterar su resultado'); continue; }
    if (g === 'db' || g === 'cadena-migraciones') {
      const sel = dbSelect(hit, ctx.added ?? new Set(), g);
      if (sel === null) add(g, 'ejecuta', `no se puede decidir por dependencias (${hit.length} archivo(s), p. ej. ${hit[0]}): compuerta completa`, seconds[g]);
      else if (!sel.length) add(g, 'reutiliza', `el mapa de dependencias confirma que ninguna prueba lee los ${hit.length} archivo(s) cambiado(s)`);
      else add(g, 'ejecuta', `solo ${sel.length} de ${Math.max(sel.length, dbTotal())} prueba(s) dependen de lo cambiado (mapa de dependencias)`, (seconds[g] ?? 0) * (sel.length / Math.max(sel.length, dbTotal())));
      continue;
    }
    add(g, 'ejecuta', `${hit.length} archivo(s) la afectan (p. ej. ${hit[0]})`, seconds[g]);
  }
  const erpHit = changed.filter((f) => gateAffected('erp-desktop', f));
  if (!erpHit.length) { for (const g of ERP) add(g, 'reutiliza', 'ningún archivo cambiado puede alterar su resultado'); return rows; }
  const sel = specsForChanges(erpHit, specNames, ctx);
  const wide = erpHit.some((f) => layoutCritical(f) && !moduleScoped(f));
  for (const g of ERP) {
    if (sel.all || wide) add(g, 'ejecuta', sel.all ? `todo lo afectado: «${sel.because ?? erpHit[0]}» es un archivo compartido` : 'maquetación global cambiada: completo', seconds[g]);
    else add(g, 'ejecuta', `módulo ${sel.modules?.join(', ') || 'propio'}: ${sel.specs.length} de ${specNames.length} especificaciones`, (seconds[g] ?? 0) * (sel.specs.length / Math.max(1, specNames.length)));
  }
  return rows;
}

export function summarizePlan(rows) {
  const sum = (xs) => xs.reduce((s, r) => s + r.segundos, 0);
  return { ejecuta: rows.filter((r) => r.accion !== 'reutiliza'), reutiliza: rows.filter((r) => r.accion === 'reutiliza'), segundos: sum(rows) };
}

export function formatPlan(rows, header = []) {
  const s = summarizePlan(rows), out = [...header];
  const w = Math.max(...rows.map((r) => r.gate.length));
  for (const r of rows) out.push(`  ${r.accion === 'reutiliza' ? '↺ reutiliza' : r.accion === 'siempre' ? '● siempre   ' : '▶ ejecuta   '} ${r.gate.padEnd(w)}  ${String(r.segundos || '').padStart(5)}${r.segundos ? ' s' : '  '}  ${r.razon}`);
  out.push(`  estimado: ${Math.round(s.segundos / 60)} min (mediana histórica; las compuertas «ejecuta» parciales cuentan como cota superior). Reutilizadas: ${s.reutiliza.length}.`);
  return out.join('\n');
}
