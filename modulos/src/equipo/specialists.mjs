// Especialistas temporales bajo demanda (reglas ESP-001…015). Puro y sin red: no son modelos ni procesos propios, sino un perfil acotado
// que usa la misma Central de Inteligencia y Biblioteca. Misión, supervisor permanente, permisos mínimos, presupuesto y vencimiento; sin recursión.
import { AGENTS } from './agents.mjs';
import { levelOf } from './autonomy.mjs';

export const MAX_ACTIVE = 3;
export const MAX_DAYS = 30;
/** Ámbitos donde un especialista no sustituye a un profesional humano habilitado: solo preparan material para su revisión. */
const REGULATED = /(juridic|legal|contable|impositiv|laboral|medic|salud|fiscal)/;

const fail = (reason, extra = {}) => ({ ok: false, reason, ...extra });
const iso = (t) => new Date(t).toISOString();

/** ¿El equipo permanente puede resolver la necesidad? Se verifica primero (ESP-002). */
export function teamCanResolve(need, team = Object.keys(AGENTS)) {
  const text = String(need?.topic ?? '').toLowerCase();
  const map = [['ventas|atencion|clientes', 'lu'], ['marca|diseno|imagen', 'nico'], ['redes|seo|instagram|facebook', 'vale'], ['publicidad|anuncios', 'juli'], ['estrategia|expansion', 'sofi'],
    ['stock|compras|logistica', 'mati'], ['seguridad|auditoria', 'vigia'], ['personas|capacitacion|rrhh', 'caro'], ['finanzas|costos|flujo', 'vicky'], ['tecnologia|automatizacion|api', 'tomi']];
  const hit = map.find(([re]) => new RegExp(re).test(text));
  return hit && team.includes(hit[1]) ? hit[1] : null;
}

/** Crea un especialista temporal. No puede crearlo otro especialista (sin recursión) ni sin supervisor permanente. */
export function createSpecialist(req, { active = [], now = Date.now(), team = Object.keys(AGENTS), createdBy = 'central' } = {}) {
  if (createdBy !== 'central') return fail('creacion_recursiva');   // solo CENTRAL, por protocolo; un especialista nunca crea otro
  if (req.parent_specialist) return fail('creacion_recursiva');
  for (const k of ['mission', 'specialty', 'expected_result', 'supervisor', 'tools', 'duration_days', 'finish_when']) if (req[k] === undefined || req[k] === null || req[k] === '') return fail(`falta_${k}`);
  if (!Object.hasOwn(AGENTS, req.supervisor)) return fail('supervisor_invalido');
  if (!Number.isInteger(req.duration_days) || req.duration_days < 1 || req.duration_days > MAX_DAYS) return fail('duracion_invalida');
  if (!Number.isInteger(req.budget_cents ?? 0) || (req.budget_cents ?? 0) < 0) return fail('presupuesto_invalido');
  if (active.filter((s) => s.status === 'active').length >= MAX_ACTIVE) return fail('tope_de_especialistas');
  const existing = teamCanResolve({ topic: `${req.specialty} ${req.mission}` }, team);
  if (existing && !req.justification) return fail('el_equipo_permanente_puede_resolverlo', { suggested: existing });
  if (!Array.isArray(req.tools) || req.tools.some((t) => levelOf(t) > 3)) return fail('permisos_excesivos');   // mínimos: solo lectura, borradores y recomendaciones
  const regulated = REGULATED.test(`${req.specialty} ${req.mission}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  return { ok: true, specialist: { id: `esp-${req.specialty.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}-${Math.abs(now) % 100000}`, mission: req.mission, specialty: req.specialty, expected_result: req.expected_result,
    supervisor: req.supervisor, tools: [...req.tools], budget_cents: req.budget_cents ?? 0, status: 'active', created_at: iso(now), expires_at: iso(now + req.duration_days * 86400000), finish_when: req.finish_when,
    human_review_required: regulated, evidence: [], knowledge_candidates: [] } };
}

/** Un especialista solo usa sus herramientas mientras esté activo y vigente. */
export function canUseTool(spec, tool, now = Date.now()) {
  if (!spec || spec.status !== 'active') return { allow: false, reason: `estado_${spec?.status ?? 'inexistente'}` };
  if (Date.parse(spec.expires_at) <= now) return { allow: false, reason: 'vencido' };
  if (!spec.tools.includes(tool) || levelOf(tool) > 3) return { allow: false, reason: 'herramienta_no_permitida' };
  return { allow: true, reason: 'permiso_temporal' };
}

/** Registra evidencia; solo el conocimiento VALIDADO puede pasar a la Biblioteca (ESP-011). */
export function addEvidence(spec, { summary, source, validated = false }) {
  if (!summary || !source) return fail('evidencia_incompleta');
  const e = { summary: String(summary).slice(0, 500), source: String(source).slice(0, 300), validated: Boolean(validated) };
  return { ok: true, specialist: { ...spec, evidence: [...spec.evidence, e], knowledge_candidates: e.validated ? [...spec.knowledge_candidates, e] : spec.knowledge_candidates } };
}

/** Al finalizar, cancelar o vencer: se revocan los accesos y se archivan los resultados. Solo el conocimiento validado se transfiere. */
export function closeSpecialist(spec, reason, now = Date.now()) {
  if (!['completed', 'cancelled', 'expired'].includes(reason)) return fail('motivo_invalido');
  return { ok: true, specialist: { ...spec, status: reason, tools: [], closed_at: iso(now) }, archive: { id: spec.id, mission: spec.mission, evidence: spec.evidence }, transfer_to_library: spec.knowledge_candidates };
}

/** Barrido: vence los especialistas cuya fecha pasó (no hay proceso permanente: se llama dentro de las ejecuciones existentes). */
export function sweepExpired(list, now = Date.now()) {
  return list.map((s) => (s.status === 'active' && Date.parse(s.expires_at) <= now ? closeSpecialist(s, 'expired', now).specialist : s));
}
