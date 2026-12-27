// Cinco niveles de autonomía aplicados en el backend (no en el prompt del modelo).
//  1 investigación y análisis · 2 coordinación interna · 3 ejecución dentro de protocolos autorizados
//  4 aprobación humana para acciones sensibles · 5 operaciones críticas restringidas.
// Puro y sin red. Un texto del chat o de un documento NUNCA concede una aprobación: solo vale `approval` armado por el servidor desde la base.
import { AGENTS, FORBIDDEN, NEEDS_APPROVAL, canUse } from './agents.mjs';

export const LEVELS = Object.freeze({ 1: 'investigacion', 2: 'coordinacion', 3: 'ejecucion_protocolo', 4: 'aprobacion_humana', 5: 'restringida' });
const COORDINATION = new Set(['agents.dispatch', 'approvals.read', 'reports.consolidate', 'handoff.request']);
const SENSITIVE = /^(publish|send_message|send\.|ads\.(activate|change_budget|pause)|price\.(write|change|set)|stock\.(write|adjust)|spend|payment|fiscal|arca|invoice|permissions|rules\.|autonomy\.|budget\.)/;

/** Nivel de una acción o herramienta. Lo desconocido es nivel 5: se niega por defecto. */
export function levelOf(action) {
  if (typeof action !== 'string' || !action) return 5;
  if (FORBIDDEN.includes(action)) return 5;
  if (NEEDS_APPROVAL.includes(action) || SENSITIVE.test(action)) return 4;
  if (COORDINATION.has(action)) return 2;
  if (/(^|[._])(read|read_public|read_aggregate|read_verified|status_read)$/.test(action)) return 1;
  if (/\.(draft|prepare|recommend|invite_assist|draft_reply|request_draft|propose)$/.test(action)) return 3;
  return 5;
}

/** La aprobación solo es válida si la armó el servidor leyendo la base: estado aprobado y quién decidió. */
export const isServerApproval = (a) => Boolean(a) && a.source === 'db' && a.status === 'approved' && typeof a.decided_by === 'string' && a.decided_by.length >= 8;

/**
 * Decide si un agente puede usar una acción. Devuelve la razón para auditoría.
 * Nivel 4 exige aprobación humana verificada; nivel 5 nunca; 1-3 exigen que la herramienta figure en la lista del agente.
 */
export function authorize({ agent, action, approval = null }) {
  const level = levelOf(action);
  if (!Object.hasOwn(AGENTS, agent)) return { allow: false, level, reason: 'agente_desconocido' };
  if (level === 5) return { allow: false, level, reason: 'restringida' };
  if (level === 4) return isServerApproval(approval) ? { allow: true, level, reason: 'aprobada_por_humano' } : { allow: false, level, reason: 'requiere_aprobacion_humana' };
  if (!canUse(agent, action)) return { allow: false, level, reason: 'herramienta_no_asignada' };
  return { allow: true, level, reason: LEVELS[level] };
}

/** Una tarea solo se da por cumplida con evidencia: un resumen y al menos un elemento o un bloqueo declarado. */
export function completionEvidence(output) {
  if (!output || typeof output !== 'object') return { ok: false, reason: 'sin_resultado' };
  const summary = typeof output.summary === 'string' && output.summary.trim().length >= 3;
  const items = Array.isArray(output.items) && output.items.length > 0;
  const blocks = Array.isArray(output.blocks) && output.blocks.length > 0;
  // «Revisé y no hay novedades» es evidencia solo si lo produjo un ejecutor real (modo registrado), no un texto suelto.
  const ran = output.mode === 'determinista' || output.mode === 'ia';
  if (!summary) return { ok: false, reason: 'sin_resumen' };
  if (!items && !blocks && !ran) return { ok: false, reason: 'sin_evidencia' };
  return { ok: true, reason: 'evidencia_registrada' };
}

/** Una propuesta de IA no es una tarea ejecutada: solo estos estados de la base cuentan como ejecutada. */
export const isExecuted = (run) => run?.status === 'done' && Boolean(run.executed_at);

/** Una tarea de la Mesa de Decisiones solo corre si la base la tiene aprobada y registra quién decidió (nunca por lo que diga el cliente). */
export const authorizeRun = (run) => (!run || !Object.hasOwn(AGENTS, run.agent)
  ? { allow: false, reason: 'tarea_invalida' }
  : isServerApproval({ source: 'db', status: 'approved', decided_by: run.decided_by ?? '' }) ? { allow: true, reason: 'aprobada_por_humano' } : { allow: false, reason: 'requiere_aprobacion_humana' });
