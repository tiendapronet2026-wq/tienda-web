#!/usr/bin/env node
// la empresa · guardia técnico de comandos (hook PreToolUse de Claude Code, herramienta Bash). Impide por MECANISMO las verificaciones masivas fuera del procedimiento incremental:
//   - suites completas de Playwright (sin indicar especificaciones) y los scripts npm que las lanzan;
//   - `verify --full/--completa` sin `--motivo "causa técnica"`;
//   - `verify` envuelto en `timeout` (mata compuertas a medias y obliga a repetirlas).
// Lo correcto: `nba-release.mjs plan` (qué corresponde, sin ejecutar), `preview <spec>` (muestras sin certificar) y `verify` (incremental, reutiliza evidencias).
// Salida de emergencia, deliberada y visible en el comando: anteponer NBA_GUARD_OK="motivo". Falla abierto: si el hook no puede decidir, no bloquea.
import { readFileSync } from 'node:fs';

const MSG = 'Usá `node scripts/release/nba-release.mjs plan` (qué corresponde, sin ejecutar), `preview <spec>` (muestras sin certificar) o `verify` (incremental). Excepción justificada: anteponer NBA_GUARD_OK="motivo".';

export function decide(command) {
  const c = String(command ?? '');
  if (/\bNBA_GUARD_OK=\S/.test(c)) return { deny: false };
  if (/\btimeout\b[^|&;\n]*nba-release\.mjs\s+verify/.test(c)) return { deny: true, reason: 'verify no se envuelve en `timeout`: corta compuertas a medias y obliga a repetirlas. Dejalo correr en segundo plano. ' + MSG };
  if (/nba-release\.mjs\s+verify\b[^|&;\n]*--(full|completa)\b/.test(c) && !/--motivo\b/.test(c)) return { deny: true, reason: 'verify --full/--completa repite TODO: exige --motivo "causa técnica" (queda en la evidencia). ' + MSG };
  if (/\b(npx\s+)?playwright\s+test\b/.test(c) && !/--list\b/.test(c) && !/\.spec\.[tj]s\b|\s--grep\b|\s-g\s|tests\/[\w./-]+/.test(c)) return { deny: true, reason: 'Playwright sin indicar especificaciones ejecuta la suite completa. ' + MSG };
  if (/\bnpm\s+run\s+(test:e2e|test:erp|test:db|test:bot|test:auth|test:db-real)\b/.test(c)) return { deny: true, reason: 'Ese script npm lanza una suite completa fuera del procedimiento incremental. ' + MSG };
  return { deny: false };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/').replace(/^([A-Za-z]):/, '/$1:')}` || process.argv[1]?.endsWith('guard-comandos.mjs')) {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
    if (input.tool_name === 'Bash') {
      const d = decide(input.tool_input?.command);
      if (d.deny) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: d.reason } }));
    }
  } catch { /* falla abierto */ }
}
