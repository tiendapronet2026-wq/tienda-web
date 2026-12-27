// Verificador local incremental de Tienda Pro. No publica ni toca datos. Uso y criterios: docs/RELEASE.md
//   npm run verificar                          certifica el commit actual (reutiliza lo que sigue vigente)
//   npm run verificar -- --completa            repite todo
//   npm run verificar:estado                   muestra la última evidencia
//   npm run verificar:produccion               comprueba el sitio publicado (solo lectura)
//   npm run verificar -- registrar-migraciones agrega al libro las migraciones nuevas
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { OBLIGATORIAS, certificado, decidirReutilizacion, huella, revisarAuditoria, revisarMigraciones } from "./lib.mjs";

const RAIZ = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const DIR = join(RAIZ, ".release");
const HISTORIAL = join(DIR, "historial.json");
const LIBRO = join(RAIZ, "supabase", "MIGRACIONES.json");
const SITIO = process.env.TIENDAPRO_SITIO ?? "https://www.tiendapro.net";
const args = process.argv.slice(2);
const WIN = process.platform === "win32";

const git = (...a) => spawnSync("git", a, { cwd: RAIZ, encoding: "utf8" });
const leer = (f, defecto) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return defecto; } };
const huellasSql = () => Object.fromEntries(readdirSync(join(RAIZ, "supabase", "migrations")).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => [f, huella(readFileSync(join(RAIZ, "supabase", "migrations", f), "utf8"))]));

// Igual que el antiguo CI: valores de relleno, para que compilar no dependa de secretos reales.
const ENV = {
  ...process.env, NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_SUPABASE_URL: "https://placeholder.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "placeholder",
  NEXT_PUBLIC_SITE_URL: "https://www.tiendapro.net",
};

function correr(cmd) {
  return new Promise((ok) => {
    const t = Date.now(); let salida = "";
    const p = spawn(cmd, { cwd: RAIZ, env: ENV, shell: true });
    p.stdout.on("data", (d) => (salida += d)); p.stderr.on("data", (d) => (salida += d));
    p.on("error", (e) => ok({ codigo: 1, salida: String(e), segundos: 0 }));
    p.on("close", (codigo) => ok({ codigo, salida, segundos: Math.round((Date.now() - t) / 1000) }));
  });
}

function buscarGitleaks() {
  if (spawnSync("gitleaks version", { shell: true }).status === 0) return "gitleaks";
  const base = join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Packages");
  if (!WIN || !existsSync(base)) return null;
  const dir = readdirSync(base).find((d) => d.startsWith("Gitleaks.Gitleaks"));
  const exe = dir && join(base, dir, "gitleaks.exe");
  return exe && existsSync(exe) ? `"${exe}"` : null;
}

async function verificar() {
  const inicio = Date.now(), completa = args.includes("--completa");
  mkdirSync(DIR, { recursive: true });
  const sha = git("rev-parse", "HEAD").stdout.trim();
  const limpio = git("status", "--porcelain").stdout.trim() === "";
  const entorno = huella(readdirSync(RAIZ).filter((f) => f.startsWith(".env") && f !== ".env.example").sort().map((f) => f + readFileSync(join(RAIZ, f), "utf8")).join("\n"));
  const historial = leer(HISTORIAL, []);
  const resultados = {};

  const anotar = (compuerta, r) => {
    resultados[compuerta] = r;
    const icono = { aprobada: "✓", reutilizada: "↺", fallida: "✗", omitida: "○" }[r.estado];
    console.log(`${icono} ${compuerta.padEnd(13)} ${String(r.segundos ?? 0).padStart(4)} s  ${r.motivo ?? ""}`);
    if (r.estado === "fallida" && r.salida) console.log(r.salida.split("\n").slice(-25).join("\n"));
    // Se guarda al terminar cada compuerta: una corrida interrumpida conserva lo aprobado.
    if (r.estado === "aprobada" || r.estado === "fallida") {
      historial.unshift({ compuerta, estado: r.estado, sha, limpio, node: process.version, entorno, cmd: r.cmd ?? "", segundos: r.segundos ?? 0, fecha: new Date().toISOString() });
      writeFileSync(HISTORIAL, JSON.stringify(historial.slice(0, 200), null, 1));
    }
  };
  const ejecutar = async (compuerta, cmd, juzgar = (r) => ({ ok: r.codigo === 0 }), motivo = "") => {
    const r = await correr(cmd); const j = juzgar(r);
    anotar(compuerta, { estado: j.ok ? "aprobada" : "fallida", cmd, segundos: r.segundos, motivo: j.detalle ?? motivo, salida: r.salida });
  };
  const sigue = () => !Object.values(resultados).some((r) => r.estado === "fallida");

  console.log(`Tienda Pro · ${sha.slice(0, 8)} · Node ${process.version}${completa ? " · completa" : ""}`);
  anotar("arbol-limpio", { estado: limpio ? "aprobada" : "fallida", motivo: limpio ? "" : "confirmá los cambios: la evidencia vale para un commit exacto" });
  const errores = revisarMigraciones(leer(LIBRO, { migraciones: {} }).migraciones, huellasSql());
  anotar("migraciones", { estado: errores.length ? "fallida" : "aprobada", motivo: errores[0] ?? "libro y archivos coinciden", salida: errores.join("\n") });

  // Primero lo barato y lo de seguridad.
  const gitleaks = buscarGitleaks();
  await Promise.all([
    ejecutar("verificador", "npm run test:release"),
    gitleaks ? ejecutar("secretos", `${gitleaks} git . --redact --no-banner`, undefined, "historial completo de la rama")
      : anotar("secretos", { estado: "fallida", motivo: "falta gitleaks (scripts/entorno/preparar.ps1 -Instalar)" }),
    ejecutar("dependencias", "npm audit --json", (r) => { try { return revisarAuditoria(JSON.parse(r.salida)); } catch { return revisarAuditoria(null); } }),
  ]);

  if (sigue()) {
    const marca = join(RAIZ, "node_modules", ".tiendapro-lock"), lock = huella(readFileSync(join(RAIZ, "package-lock.json"), "utf8")) + process.version;
    if (!completa && existsSync(marca) && readFileSync(marca, "utf8") === lock) anotar("instalacion", { estado: "reutilizada", motivo: "package-lock.json sin cambios" });
    else { await ejecutar("instalacion", "npm ci --no-fund --no-audit"); if (sigue()) writeFileSync(marca, lock); }
  }
  if (sigue()) {
    const cambiados = (base) => { const r = git("diff", "--name-only", "--no-renames", base, "HEAD"); return r.status === 0 ? r.stdout.split("\n").filter(Boolean) : null; };
    await Promise.all([["base-datos", "npm run test:db"], ["lint", "npm run lint"], ["pruebas", "npm test"], ["compilacion", "npm run build"]].map(([compuerta, cmd]) => {
      const d = completa ? { reutiliza: false, motivo: "corrida completa" } : decidirReutilizacion({ compuerta, historial, cmd, node: process.version, entorno, limpio, ahora: Date.now(), cambiados });
      return d.reutiliza ? anotar(compuerta, { estado: "reutilizada", motivo: d.motivo, origen: d.origen }) : ejecutar(compuerta, cmd, undefined, d.motivo);
    }));
  }
  for (const c of OBLIGATORIAS) if (!resultados[c]) anotar(c, { estado: "omitida", motivo: "se detuvo por un fallo anterior" });

  const ok = certificado(resultados);
  const evidencia = { sha, fecha: new Date().toISOString(), node: process.version, certificado: ok, segundos: Math.round((Date.now() - inicio) / 1000), resultados: Object.fromEntries(Object.entries(resultados).map(([k, v]) => [k, { ...v, salida: undefined }])) };
  writeFileSync(join(DIR, `evidencia-${sha.slice(0, 12)}.json`), JSON.stringify(evidencia, null, 1));
  console.log(ok ? `CERTIFICADO ${sha.slice(0, 8)} en ${evidencia.segundos} s` : `NO CERTIFICADO ${sha.slice(0, 8)}`);
  return ok ? 0 : 1;
}

async function produccion() {
  // [ruta, estado esperado]: públicas abiertas y privadas cerradas sin sesión.
  const rutas = [["/", 200], ["/productos", 307], ["/carrito", 200], ["/login", 200], ["/checkout", 307], ["/mis-compras", 307], ["/admin", 307], ["/control", 307], ["/app", 307], ["/api/bridge/v1/tasks", 401], ["/api/integrations/meta/whatsapp/webhook", 403]];
  const filas = await Promise.all(rutas.map(async ([ruta, espera]) => {
    try { const r = await fetch(SITIO + ruta, { redirect: "manual", signal: AbortSignal.timeout(20000) }); return { ruta, espera, real: r.status }; }
    catch (e) { return { ruta, espera, real: e.name }; }
  }));
  for (const f of filas) console.log(`${f.real === f.espera ? "✓" : "✗"} ${String(f.real).padEnd(4)} ${f.ruta}${f.real === f.espera ? "" : ` (se esperaba ${f.espera})`}`);
  return filas.every((f) => f.real === f.espera) ? 0 : 1;
}

function registrar() {
  const libro = leer(LIBRO, { migraciones: {} }), reales = huellasSql();
  const graves = revisarMigraciones(libro.migraciones, reales).filter((e) => !e.startsWith("migración sin registrar"));
  if (graves.length) { console.error(graves.join("\n")); return 1; }
  const nuevas = Object.keys(reales).filter((n) => !(n in libro.migraciones));
  libro.migraciones = { ...libro.migraciones, ...Object.fromEntries(nuevas.map((n) => [n, reales[n]])) };
  writeFileSync(LIBRO, JSON.stringify(libro, null, 2) + "\n");
  console.log(`${nuevas.length} registrada(s), ${Object.keys(libro.migraciones).length} en total`);
  return 0;
}

function estado() {
  const archivos = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.startsWith("evidencia-")) : [];
  const e = archivos.map((f) => leer(join(DIR, f), null)).filter(Boolean).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  if (!e) { console.log("Sin evidencias en esta copia. Ejecutá: npm run verificar"); return 0; }
  const actual = git("rev-parse", "HEAD").stdout.trim() === e.sha;
  console.log(`${e.certificado ? "CERTIFICADO" : "NO CERTIFICADO"} ${e.sha.slice(0, 8)} · ${e.fecha} · ${actual ? "commit actual" : "NO es el commit actual"}`);
  for (const [k, v] of Object.entries(e.resultados)) console.log(`  ${k.padEnd(13)} ${v.estado}  ${v.motivo ?? ""}`);
  return 0;
}

const orden = args.find((a) => !a.startsWith("--")) ?? "verificar";
const ordenes = { verificar, estado, produccion, "registrar-migraciones": registrar };
if (!ordenes[orden]) { console.error(`Orden desconocida: ${orden}`); process.exitCode = 2; }
else process.exitCode = await ordenes[orden]();
