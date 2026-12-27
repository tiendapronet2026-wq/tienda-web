// BASE MAESTRA · selector de pruebas reutilizable (E-009/E-016): núcleo genérico, sin datos de proyecto. Origen y copia viva en la empresa: scripts/release/selector-core.mjs (misma lógica, mismas pruebas).
// Cada proyecto aporta su manifiesto de módulos, rutas compartidas y entradas enrutadoras (ver selector-pruebas.md); no se sobrescribe lo particular.

/** Palabras de SQL que el extractor de objetos de una migración nunca toma por nombre. */
const SQL_NOISE = new Set(['exists', 'public', 'select', 'where', 'values', 'using', 'check', 'default', 'null', 'true', 'false', 'only', 'set', 'auth', 'extensions']);
/** Objetos que crea, altera o consulta una migración (tablas, funciones, vistas, tipos, políticas, columnas de INSERT/UPDATE/FROM public.x). */
export function migrationObjects(sql) {
  const body = String(sql).replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, ''), out = new Set();
  for (const m of body.matchAll(/\b(?:table|function|view|type|trigger|policy|index|constraint)\s+(?:if\s+(?:not\s+)?exists\s+)?(?:public\.)?"?([a-z][a-z0-9_]{3,})"?/gi)) out.add(m[1].toLowerCase());
  for (const m of body.matchAll(/\b(?:on|into|from|update|join)\s+(?:only\s+)?public\.([a-z][a-z0-9_]{2,})/gi)) out.add(m[1].toLowerCase());
  return [...out].filter((x) => !SQL_NOISE.has(x)).sort();
}

/** ¿El diff de un archivo solo AGREGA nombres de migraciones nuevas (p. ej. la lista de migraciones del emulador)? */
export function onlyAddsMigrationNames(diffText, names) {
  const lines = String(diffText).split(/\r?\n/).filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  const plus = lines.filter((l) => l[0] === '+'), minus = lines.filter((l) => l[0] === '-');
  if (!plus.length) return false;
  if (!minus.length) return plus.every((l) => names.some((n) => l.includes(n)));
  // la lista de migraciones está en UNA línea que se reescribe: igual salvo los nombres agregados (y sus comillas, comas y espacios)
  const bare = (ls) => names.reduce((t, n) => t.split(n).join(''), ls.map((l) => l.slice(1)).join('')).replace(/[\s,'"]/g, '');
  return plus.some((l) => names.some((n) => l.includes(n))) && bare(plus) === bare(minus);
}

/** ¿Todas las líneas agregadas o quitadas del diff coinciden con `re`? (sin líneas de cambio → false) */
export function onlyTouches(diffText, re) {
  const lines = String(diffText).split(/\r?\n/).filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  return lines.length > 0 && lines.every((l) => re.test(l));
}


/** Destinos (archivo de especificación, con :línea opcional) que nombra un comando de Playwright. */
export const targetsOfCmd = (cmd) => String(cmd ?? '').split(/\s+/).filter((t) => /^(?:apps\/web\/)?tests\/[\w./-]+\.spec\.ts(?::\d+)?$/.test(t)).map((t) => t.replace(/^apps\/web\//, ''));
export const specOf = (t) => String(t).replace(/:\d+$/, '');
/**
 * Qué destinos respalda la aprobación de una compuerta: 'ALL' (comando completo), los de `cubre` (corrida selectiva que los acumuló), los del comando
 * (selectiva sin `cubre`) o los de `parcial`. Una prueba que no se ejecutó nunca figura aquí.
 */
export function coverageOf(rec) {
  if (Array.isArray(rec.cubre)) return rec.cubre;
  if (Array.isArray(rec.parcial)) return rec.parcial.map((t) => t.replace(/^apps\/web\//, ''));
  const t = targetsOfCmd(rec.cmd);
  return t.length ? t : 'ALL';
}
/**
 * Acumula aprobaciones selectivas válidas: de `targets`, ¿cuáles NO están respaldados por alguna evidencia aprobada, del mismo Node, con el árbol limpio, vigente,
 * que los ejecutó (o cubrió) y cuyos cambios posteriores no los invalidan? `invalidates(sha)` → { all:true } | { specs:Set } | null (no comparable → no cuenta).
 * Devuelve { missing, sources:[{sha,at}], desde } (desde = fecha de la ejecución real más antigua usada).
 */
export function uncoveredTargets({ targets, gate, evidences, invalidates, node, now, maxAgeMs }) {
  const missing = [], sources = new Map(); let desde = null;
  const memo = new Map(); const inv = (sha) => { if (!memo.has(sha)) memo.set(sha, invalidates(sha)); return memo.get(sha); };
  for (const t of targets) {
    let ok = false;
    for (const e of evidences) {
      const rec = e?.gates?.[gate];
      if (!rec || rec.status !== 'pass' || e.gates['git-clean']?.status !== 'pass' || e.node !== node) continue;
      const cov = coverageOf(rec);
      if (cov !== 'ALL' && !cov.some((c) => c === t || c === specOf(t) && c === specOf(c))) continue;
      const origin = rec.reused ?? { sha: e.sha, at: e.at }, at = rec.desde ?? origin.at;
      if (!(now - Date.parse(at) < maxAgeMs)) continue;
      const r = inv(origin.sha);
      if (!r || r.all || r.specs.has(specOf(t))) continue;
      ok = true; sources.set(origin.sha, origin); if (desde === null || Date.parse(at) < Date.parse(desde)) desde = at; break;
    }
    if (!ok) missing.push(t);
  }
  return { missing, sources: [...sources.values()], desde };
}
