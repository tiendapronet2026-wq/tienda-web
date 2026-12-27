// Lógica pura del verificador incremental (sin red ni procesos): qué compuerta puede reutilizar una aprobación anterior.
// Regla: una prueba aprobada sigue valiendo mientras no cambien sus entradas, su comando ni su entorno. Ante la duda, se repite.
import { createHash } from "node:crypto";

export const MAX_EDAD_MS = 7 * 24 * 60 * 60 * 1000;

/** Compuertas que se ejecutan siempre: seguridad y estado. Nunca se reutilizan. */
export const SIEMPRE = ["arbol-limpio", "verificador", "migraciones", "secretos", "dependencias"];
/** Compuertas que admiten reutilización. */
export const REUTILIZABLES = ["base-datos", "lint", "pruebas", "compilacion"];
export const OBLIGATORIAS = [...SIEMPRE, "instalacion", ...REUTILIZABLES];

const DOCUMENTAL = /^docs\/|^\.cursor\/|^\.claude\/|^\.github\/|\.(md|mdc)$|^\.(gitignore|gitleaksignore|gitleaks\.toml|vercelignore|mcp\.json)$/;
const SQL = /^supabase\//;
const HERRAMIENTAS = /^scripts\/(release|entorno)\//;

/** Archivos que NO pueden cambiar el resultado de cada compuerta. Todo lo demás la invalida (también lo desconocido). */
const INERTES = {
  // Depende solo de las migraciones, sus pruebas y las dependencias.
  "base-datos": [/^(?!supabase\/|docs\/supabase-|package(-lock)?\.json$)/],
  lint: [DOCUMENTAL, SQL, /^public\//, /\.(css|ps1|sh|sql)$/],
  pruebas: [DOCUMENTAL, SQL, HERRAMIENTAS, /^public\//, /^e2e\//, /\.css$/],
  compilacion: [DOCUMENTAL, SQL, HERRAMIENTAS, /^scripts\/[^/]+\.(mjs|sql)$/],
};

export function afecta(compuerta, archivo) {
  return !(INERTES[compuerta] ?? []).some((re) => re.test(archivo));
}

/**
 * ¿Se puede reutilizar? `historial` va de la corrida más nueva a la más vieja.
 * `cambiados(sha)` devuelve los archivos cambiados desde ese commit, o null si no se puede comparar.
 */
export function decidirReutilizacion({ compuerta, historial, cmd, node, entorno, limpio, ahora, cambiados }) {
  if (!limpio) return { reutiliza: false, motivo: "hay cambios sin confirmar" };
  const ultimo = historial.find((h) => h.compuerta === compuerta);
  if (!ultimo) return { reutiliza: false, motivo: "sin evidencia previa" };
  // Solo cuenta la corrida MÁS RECIENTE: un verde viejo no tapa un fallo nuevo.
  if (ultimo.estado !== "aprobada") return { reutiliza: false, motivo: `la última corrida quedó ${ultimo.estado}` };
  if (!ultimo.limpio) return { reutiliza: false, motivo: "la aprobación se hizo con cambios sin confirmar" };
  if (ultimo.cmd !== cmd) return { reutiliza: false, motivo: "cambió el comando" };
  if (ultimo.node !== node) return { reutiliza: false, motivo: "cambió la versión de Node" };
  if (ultimo.entorno !== entorno) return { reutiliza: false, motivo: "cambió un archivo .env local" };
  if (!(ahora - Date.parse(ultimo.fecha) < MAX_EDAD_MS)) return { reutiliza: false, motivo: "evidencia de más de 7 días" };
  const lista = cambiados(ultimo.sha);
  if (lista === null) return { reutiliza: false, motivo: "no se puede comparar con el commit aprobado" };
  const culpables = lista.filter((f) => afecta(compuerta, f));
  if (culpables.length) return { reutiliza: false, motivo: `${culpables.length} archivo(s) la afectan, p. ej. ${culpables[0]}` };
  return { reutiliza: true, motivo: `aprobada en ${ultimo.sha.slice(0, 8)}; nada de lo cambiado la afecta`, origen: ultimo };
}

/** Huella independiente del fin de línea (Windows y Linux dan la misma). */
export const huella = (texto) => createHash("sha256").update(String(texto).replace(/\r\n/g, "\n")).digest("hex");

/** Compara el libro de migraciones con los archivos reales. Una migración registrada nunca se edita ni se borra. */
export function revisarMigraciones(libro, archivos) {
  const errores = [];
  for (const [nombre, sha] of Object.entries(libro)) {
    if (!(nombre in archivos)) errores.push(`falta la migración registrada ${nombre}`);
    else if (archivos[nombre] !== sha) errores.push(`se modificó la migración registrada ${nombre}`);
  }
  for (const nombre of Object.keys(archivos)) {
    if (!(nombre in libro)) errores.push(`migración sin registrar: ${nombre} (npm run verificar -- registrar-migraciones)`);
  }
  return errores;
}

/** Un informe de npm audit ilegible o con error NO es un aprobado. */
export function revisarAuditoria(informe) {
  if (!informe || informe.error || !informe.metadata?.vulnerabilities) return { ok: false, detalle: "npm audit no devolvió un informe válido" };
  const v = informe.metadata.vulnerabilities;
  return { ok: !(v.high || v.critical), detalle: `críticas ${v.critical}, altas ${v.high}, moderadas ${v.moderate}, bajas ${v.low}` };
}

/** Certificado = todas las obligatorias aprobadas o reutilizadas. Omitida nunca cuenta como aprobada. */
export function certificado(resultados) {
  return OBLIGATORIAS.every((c) => ["aprobada", "reutilizada"].includes(resultados[c]?.estado));
}
