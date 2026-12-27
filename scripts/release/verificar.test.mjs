import assert from "node:assert/strict";
import { test } from "node:test";
import { OBLIGATORIAS, SIEMPRE, afecta, certificado, decidirReutilizacion, huella, revisarAuditoria, revisarMigraciones } from "./lib.mjs";

const ahora = Date.parse("2026-12-27T12:00:00Z");
const ok = { compuerta: "compilacion", estado: "aprobada", sha: "a".repeat(40), limpio: true, node: "v24", entorno: "e", cmd: "npm run build", fecha: "2026-12-27T10:00:00Z" };
const decidir = (cambios, historial = [ok], extra = {}) => decidirReutilizacion({ compuerta: "compilacion", historial, cmd: "npm run build", node: "v24", entorno: "e", limpio: true, ahora, cambiados: () => cambios, ...extra });

test("un cambio de documentación reutiliza todo", () => {
  assert.equal(decidir(["docs/STATUS.md", "AGENTS.md"]).reutiliza, true);
});
test("código, dependencias o archivos desconocidos invalidan", () => {
  for (const f of ["src/app/page.tsx", "package-lock.json", "next.config.ts", "archivo-nuevo.xyz"]) assert.equal(decidir([f]).reutiliza, false, f);
});
test("un cambio de SQL no repite compilación, pero uno de pruebas sí repite pruebas", () => {
  assert.equal(afecta("compilacion", "supabase/migrations/x.sql"), false);
  assert.equal(afecta("pruebas", "src/lib/x.test.ts"), true);
  assert.equal(afecta("base-datos", "supabase/migrations/x.sql"), true);
  assert.equal(afecta("base-datos", "docs/supabase-20260920000000_tiendapro_baseline.sql.reference"), true);
  assert.equal(afecta("base-datos", "package-lock.json"), true);
  assert.equal(afecta("base-datos", "src/app/page.tsx"), false);
});
test("un verde viejo no tapa un fallo reciente", () => {
  assert.equal(decidir([], [{ ...ok, estado: "fallida" }, ok]).reutiliza, false);
});
test("vence a los 7 días y ante cambios de Node, comando, .env o árbol sucio", () => {
  assert.equal(decidir([], [{ ...ok, fecha: "2026-12-19T10:00:00Z" }]).reutiliza, false);
  assert.equal(decidir([], [ok], { node: "v25" }).reutiliza, false);
  assert.equal(decidir([], [ok], { cmd: "otro" }).reutiliza, false);
  assert.equal(decidir([], [ok], { entorno: "otro" }).reutiliza, false);
  assert.equal(decidir([], [ok], { limpio: false }).reutiliza, false);
  assert.equal(decidir([], [{ ...ok, limpio: false }]).reutiliza, false);
  assert.equal(decidir(null).reutiliza, false);
});
test("migraciones: detecta edición, borrado y falta de registro; ignora el fin de línea", () => {
  assert.equal(huella("a\r\nb"), huella("a\nb"));
  assert.deepEqual(revisarMigraciones({ "1.sql": "x" }, { "1.sql": "x" }), []);
  assert.match(revisarMigraciones({ "1.sql": "x" }, { "1.sql": "y" })[0], /modificó/);
  assert.match(revisarMigraciones({ "1.sql": "x" }, {})[0], /falta/);
  assert.match(revisarMigraciones({}, { "1.sql": "x" })[0], /sin registrar/);
});
test("auditoría: falla con altas o críticas y ante un informe ilegible", () => {
  const con = (v) => ({ metadata: { vulnerabilities: { critical: 0, high: 0, moderate: 0, low: 0, ...v } } });
  assert.equal(revisarAuditoria(con({ moderate: 3 })).ok, true);
  assert.equal(revisarAuditoria(con({ high: 1 })).ok, false);
  assert.equal(revisarAuditoria(null).ok, false);
  assert.equal(revisarAuditoria({ error: { code: "ENOTFOUND" } }).ok, false);
});
test("una compuerta omitida o ausente impide certificar", () => {
  const todas = Object.fromEntries(OBLIGATORIAS.map((c) => [c, { estado: "aprobada" }]));
  assert.equal(certificado(todas), true);
  for (const c of OBLIGATORIAS) assert.equal(certificado({ ...todas, [c]: { estado: "omitida" } }), false, c);
  assert.ok(SIEMPRE.includes("secretos") && SIEMPRE.includes("dependencias"));
});
