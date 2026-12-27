// Departamento digital de la empresa: CENTRAL coordina 10 profesionales permanentes (docs/central/AGENTES.md).
// Registro declarativo y bajo demanda: no hay procesos permanentes. Cada agente solo usa las
// herramientas de su lista; nada publica, envía ni gasta sin aprobación humana (docs/central/PLAN-MAESTRO-CENTRAL.md).

const freeze = (o) => Object.freeze(o);

export const AGENTS = freeze({
  central: freeze({ name: 'CENTRAL', role: 'Dirección general digital', tools: ['agents.dispatch', 'approvals.read', 'reports.consolidate', 'alerts.read'], writes: [] }),
  sofi: freeze({ name: 'Lucía', role: 'Estrategia comercial y comunicación', tools: ['catalog.read_public', 'promotions.read', 'content.draft', 'calendar.draft'], writes: ['draft'] }),
  nico: freeze({ name: 'Leandro', role: 'Diseño y producción creativa', tools: ['catalog.read_public', 'media.read', 'content.draft'], writes: ['draft'] }),
  vale: freeze({ name: 'Valentina', role: 'Redes sociales, Google, posicionamiento y vinculación de cuentas', tools: ['connections.invite_assist', 'social.read', 'social.prepare', 'google.read', 'reviews.draft_reply', 'seo.read'], writes: ['draft'] }),
  lu: freeze({ name: 'Fernando', role: 'Ventas, atención y fidelización', tools: ['inbox.read', 'catalog.read_public', 'stock.read', 'quote.read_verified', 'handoff.request'], writes: ['reply_draft'] }),
  juli: freeze({ name: 'Julia', role: 'Publicidad, rentabilidad y piezas creativas', tools: ['ads.read', 'sales.read_aggregate', 'ads.recommend', 'creative.draft', 'catalog.read_public', 'media.read', 'content.draft'], writes: ['recommendation', 'draft'] }),
  mati: freeze({ name: 'Matías', role: 'Operaciones y seguimiento comercial', tools: ['quote.read', 'stock.read', 'followup.draft', 'appointments.read', 'reviews.request_draft'], writes: ['followup_draft'] }),
  vigia: freeze({ name: 'Santiago', role: 'Seguridad digital y auditoría', tools: ['security.status_read', 'usage.read', 'alerts.read', 'security.recommend'], writes: ['recommendation'] }),
  caro: freeze({ name: 'Carolina', role: 'Personas, talento y formación', tools: ['hr.policies_read', 'attendance.read', 'staff.status_read', 'training.propose', 'training.draft', 'announcement.draft', 'schedule.draft'], writes: ['draft'] }),
  vicky: freeze({ name: 'Victoria', role: 'Finanzas e inteligencia empresarial', tools: ['sales.read_aggregate', 'finance.read_aggregate', 'collections.read_aggregate', 'simulator.prepare', 'finance.draft'], writes: ['recommendation'] }),
  tomi: freeze({ name: 'Tomás', role: 'Tecnología, automatización e innovación', tools: ['tools.registry_read', 'alerts.read', 'research.draft', 'work_order.draft'], writes: ['technical_order_draft'] }),
});

/** Organigrama aprobado (Documento Maestro 1.4): cinco departamentos bajo la dirección de CENTRAL. */
export const DEPARTMENTS = freeze({
  comercial: freeze(['lu', 'sofi']), marketing: freeze(['nico', 'vale', 'juli']), administrativo: freeze(['mati', 'vicky']),
  tecnologico: freeze(['tomi', 'vigia']), recursos_humanos: freeze(['caro']),
});
/** Profesionales que pueden elevar incidencias directamente a la dirección humana (con sus restricciones de privacidad). */
export const DIRECT_ESCALATION = freeze(['vigia', 'vicky', 'caro', 'tomi']);
/** Perfiles que esperan una migración. Vacío desde el 19/12/2026: las migraciones 2A–2D están aplicadas en producción y los once quedan habilitados. */
export const ACTIVATION = freeze({});
export const isActive = (id) => Boolean(AGENTS[id]) && !(id in ACTIVATION);

// Acciones que requieren aprobación humana para cualquier agente.
export const NEEDS_APPROVAL = freeze(['publish', 'send_message', 'ads.activate', 'ads.change_budget', 'ads.pause']);
// Nunca disponibles para ningún agente (el ERP es la fuente de verdad y solo lo escribe personal autorizado).
export const FORBIDDEN = freeze(['stock.write', 'price.write', 'accounting.write', 'arca.write', 'secrets.read', 'sales.delete', 'permissions.write', 'migrations.apply', 'deploy.write',
  'hr.hire', 'hr.dismiss', 'hr.sanction', 'salary.write', 'payroll.write', 'funds.move', 'bank.operate', 'invoice.modify', 'software.publish', 'providers.contract', 'permissions.expand']);

export function canUse(agentId, tool) {
  const a = AGENTS[agentId];
  if (!a || FORBIDDEN.includes(tool)) return false;
  return a.tools.includes(tool);
}

export function requiresApproval(action) {
  return NEEDS_APPROVAL.includes(action);
}
