#!/usr/bin/env node
// evidencia.cjs - Estandar E-001: reutilizar resultados de compuertas (pruebas, compilacion, instalacion, verificacion)
// cuando las entradas son equivalentes. La huella es el arbol Git exacto de la carpeta de trabajo (incluye cambios sin
// commit y archivos nuevos no ignorados) o, con --alcance, solo de las rutas que afectan a la compuerta.
// La evidencia vive en <git-common-dir>/base-maestra/evidencias.json: compartida por los worktrees del repositorio,
// fuera del codigo versionado. Solo se reutiliza un resultado "ok"; una falla siempre se vuelve a ejecutar.
// No guarda salida de comandos (evita filtrar secretos): solo compuerta, huella, resultado, duracion y fecha.
//
//   huella [--alcance src,package.json] [--herramientas "node -v,npm -v"]
//   consultar <compuerta> [--alcance ..] [--herramientas ..] [--vigencia 7]      sale 0 = reutilizable, 1 = ejecutar
//   registrar <compuerta> --resultado ok|falla [--duracion seg] [--alcance ..] [--nota ".."]
//   correr <compuerta> [--alcance ..] [--herramientas ..] [--vigencia 7] [--forzar] -- <comando ...>
//   listar
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');

const limpio = s => String(s || '').replace(/(sk-|gsk_|AIza|AQ\.|ghp_|github_pat_|eyJ)[A-Za-z0-9_.\-]{12,}/g, '***').slice(0, 300);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const git = (a, env) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], env: env || process.env, timeout: 120000 }).trim();

function args(v) {
  const i = v.indexOf('--'); const cmd = i >= 0 ? v.slice(i + 1) : []; v = i >= 0 ? v.slice(0, i) : v;
  const o = { _: [], cmd };
  for (let k = 0; k < v.length; k++) {
    if (v[k].startsWith('--')) { const n = v[k].slice(2); o[n] = (v[k + 1] && !v[k + 1].startsWith('--')) ? v[++k] : true; }
    else o._.push(v[k]);
  }
  return o;
}

function repo() {
  try {
    const raiz = git(['rev-parse', '--show-toplevel']);
    const comun = path.resolve(raiz, git(['-C', raiz, 'rev-parse', '--git-common-dir']));
    const idx = path.resolve(raiz, git(['-C', raiz, 'rev-parse', '--git-path', 'index']));
    return { raiz, comun, idx };
  } catch { return null; }
}

// Arbol exacto de la carpeta de trabajo sin tocar el indice real: copia temporal del indice + git add -A + write-tree.
function huella(r, a) {
  const tmp = path.join(os.tmpdir(), `bm-idx-${process.pid}-${Date.now()}`);
  try {
    if (fs.existsSync(r.idx)) fs.copyFileSync(r.idx, tmp);
    const env = { ...process.env, GIT_INDEX_FILE: tmp };
    git(['-C', r.raiz, 'add', '-A'], env);
    const arbol = git(['-C', r.raiz, 'write-tree'], env);
    const partes = [];
    const alcance = a.alcance ? String(a.alcance).split(',').map(s => s.trim()).filter(Boolean).sort() : [];
    if (alcance.length) for (const p of alcance) { let h = 'ausente'; try { h = git(['-C', r.raiz, 'rev-parse', `${arbol}:${p.replace(/\\/g, '/')}`]); } catch {} partes.push(`${p}=${h}`); }
    else partes.push(`arbol=${arbol}`);
    if (a.herramientas) for (const c of String(a.herramientas).split(',').map(s => s.trim()).filter(Boolean)) {
      const r2 = spawnSync(c, { shell: true, encoding: 'utf8', timeout: 30000 }); partes.push(`${c}=${(r2.stdout || '').trim() || 'sin-salida'}`);
    }
    partes.push(`plataforma=${process.platform}-${process.arch}`);
    let commit = '-'; try { commit = git(['-C', r.raiz, 'rev-parse', '--short', 'HEAD']); } catch {}
    return { clave: sha(partes.join('\n')).slice(0, 24), arbol: arbol.slice(0, 12), commit, alcance: alcance.join(',') || 'todo' };
  } finally { try { fs.unlinkSync(tmp); } catch {} }
}

const archivo = r => path.join(r.comun, 'base-maestra', 'evidencias.json');
function leer(r) { try { return JSON.parse(fs.readFileSync(archivo(r), 'utf8')); } catch { return { compuertas: {} }; } }
function guardar(r, d) {
  const f = archivo(r); fs.mkdirSync(path.dirname(f), { recursive: true });
  const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(d, null, 2)); fs.renameSync(t, f);
}

function consultar(r, comp, a) {
  const h = huella(r, a), vig = Number(a.vigencia || 7) * 864e5;
  const lista = (leer(r).compuertas[comp] || []);
  const m = lista.filter(e => e.clave === h.clave).slice(-1)[0];
  if (!m) return { reutilizable: false, h, motivo: lista.length ? 'las entradas cambiaron desde la ultima ejecucion' : 'sin evidencia previa' };
  if (m.resultado !== 'ok') return { reutilizable: false, h, motivo: 'la ultima ejecucion con estas entradas fallo' };
  if (Date.now() - Date.parse(m.fecha) > vig) return { reutilizable: false, h, motivo: 'evidencia caducada' };
  return { reutilizable: true, h, ev: m };
}

function registrar(r, comp, h, resultado, duracion, nota) {
  const d = leer(r); const l = d.compuertas[comp] = d.compuertas[comp] || [];
  l.push({ clave: h.clave, commit: h.commit, arbol: h.arbol, alcance: h.alcance, resultado, duracion_s: duracion, fecha: new Date().toISOString(), nota: limpio(nota) });
  if (l.length > 50) l.splice(0, l.length - 50);
  guardar(r, d);
}

function main() {
  const [cmd, ...resto] = process.argv.slice(2); const a = args(resto);
  const r = repo();
  if (!r) { console.log('EJECUTAR: no es un repositorio Git, no hay huella confiable (no se reutiliza nada).'); process.exit(cmd === 'correr' && a.cmd.length ? spawnSync(a.cmd.join(' '), { shell: true, stdio: 'inherit' }).status || 0 : 1); }
  const comp = a._[0];
  switch (cmd) {
    case 'huella': { const h = huella(r, a); console.log(JSON.stringify(h)); return; }
    case 'consultar': {
      if (!comp) throw new Error('falta la compuerta');
      const c = consultar(r, comp, a);
      if (c.reutilizable) { console.log(`REUTILIZABLE ${comp}: ok el ${c.ev.fecha} (commit ${c.ev.commit}, arbol ${c.ev.arbol}, ${c.ev.duracion_s ?? '?'} s ahorrados).`); return; }
      console.log(`EJECUTAR ${comp}: ${c.motivo}.`); process.exit(1);
    }
    case 'registrar': {
      if (!comp || !/^(ok|falla)$/.test(a.resultado || '')) throw new Error('uso: registrar <compuerta> --resultado ok|falla');
      const h = huella(r, a); registrar(r, comp, h, a.resultado, a.duracion ? Number(a.duracion) : null, a.nota);
      console.log(`Registrado ${comp}: ${a.resultado} (commit ${h.commit}, arbol ${h.arbol}).`); return;
    }
    case 'correr': {
      if (!comp || !a.cmd.length) throw new Error('uso: correr <compuerta> -- <comando>');
      if (!a.forzar) {
        const c = consultar(r, comp, a);
        if (c.reutilizable) { console.log(`REUTILIZADO ${comp}: ok el ${c.ev.fecha} con las mismas entradas (commit ${c.ev.commit}, arbol ${c.ev.arbol}); se ahorran ${c.ev.duracion_s ?? '?'} s. Usar --forzar para repetir.`); return; }
        console.log(`EJECUTAR ${comp}: ${c.motivo}.`);
      }
      const h0 = huella(r, a), t = Date.now();
      const p = spawnSync(a.cmd.join(' '), { shell: true, stdio: 'inherit', cwd: process.cwd() });
      const dur = Math.round((Date.now() - t) / 100) / 10, ok = p.status === 0;
      // Si el comando modifico archivos de entrada (formateador, instalacion), la evidencia queda con la huella nueva.
      const h1 = huella(r, a);
      registrar(r, comp, h1, ok ? 'ok' : 'falla', dur, h1.clave !== h0.clave ? 'el comando modifico las entradas' : '');
      console.log(`${ok ? 'OK' : 'FALLA'} ${comp} en ${dur} s (evidencia registrada).`); process.exit(p.status ?? 1);
    }
    case 'listar': {
      const d = leer(r);
      for (const [k, l] of Object.entries(d.compuertas)) { const u = l[l.length - 1]; console.log(`${k.padEnd(16)} ${u.resultado.padEnd(6)} ${u.fecha}  commit ${u.commit}  ${u.duracion_s ?? '?'} s  alcance ${u.alcance}`); }
      if (!Object.keys(d.compuertas).length) console.log('Sin evidencias registradas en este repositorio.');
      return;
    }
    default: console.log('Uso: evidencia.cjs huella | consultar <compuerta> | registrar <compuerta> --resultado ok|falla | correr <compuerta> [--forzar] -- <comando> | listar');
  }
}
try { main(); } catch (e) { console.error(`Error: ${e.message}`); process.exit(2); }
