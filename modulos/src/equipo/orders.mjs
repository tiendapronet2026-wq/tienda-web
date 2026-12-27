// Circuito de órdenes del chat de CENTRAL: distingue consulta / orden / planificación / confirmación y decide a qué agente(s) va la tarea.
// Función pura y determinista (sin IA, sin red): una orden no depende de que haya cuota de IA. La creación real la hace quien llama,
// con las funciones existentes de la base (app_agent_propose / app_central_submit); la respuesta al usuario se arma SOLO con lo que la base devolvió.
import { AGENTS } from './agents.mjs';

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// Nombres con los que el titular se refiere a cada agente (ids internos: sofi, nico, vale, lu, juli, mati, vigia).
const NAMES = [
  ['sofi', /\b(sofi|sofia|lucia)\b/], ['nico', /\b(nico|leandro)\b/], ['vale', /\b(vale|valentina)\b/],
  ['lu', /\b(lu|fernando)\b/], ['juli', /\b(juli|julia)\b/], ['mati', /\b(mati|matias)\b/], ['vigia', /\b(vigia|santiago)\b/],
  ['caro', /\b(caro|carolina)\b/], ['vicky', /\b(vicky|victoria)\b/], ['tomi', /\b(tomi|tomas)\b/],
];
// Si no nombra a nadie, el tema decide; sin tema claro, CENTRAL coordina.
const TOPICS = [
  ['nico', /\b(banner|hero|imagen|foto|fotos|diseno|pieza|grafica|logo|flyer|portada)\b/],
  ['vale', /\b(instagram|facebook|redes|google|posicionamiento|seo|resenas?)\b/],
  ['lu', /\b(whatsapp|atencion|cliente|clientes|conversacion)\b/],
  ['juli', /\b(publicidad|anuncios?|ads|rentabilidad|margen|ventas)\b/],
  ['mati', /\b(presupuestos?|turnos?|seguimiento|stock|remitos?)\b/],
  ['vigia', /\b(seguridad|accesos?|contrasenas?)\b/],
  ['sofi', /\b(texto|contenido|calendario|promocion|promociones|campana|estrategia)\b/],
];
const IMPERATIVE = /\b(coordina|coordinar|coordine|coordinen|cambia|cambiar|hace|hacer|hacelo|arma|armar|prepara|preparar|genera|generar|crea|crear|publica|publicar|manda|mandar|envia|enviar|redacta|redactar|actualiza|actualizar|pone|poner|sube|subir|revisa|revisar|analiza|analizar|calcula|calcular|corregi|corregir|agrega|agregar|saca|sacar|reemplaza|reemplazar|programa|programar|elimina|eliminar|retoca|retocar|encarga|encargar|preparen|armen|generen|hagan|creen|publiquen|manden|envien|redacten|actualicen|pongan|revisen|analicen|calculen|corrijan|agreguen|cambien|programen|retoquen|elaboren|elabora|elaborar|diseña|disena|disenen|disenar)\b/;
const DELEGATE = /\b(decile|decirle|pedile|pedirle|encargale|encargarle|avisale|avisarle)\b|\b(te pido que|quiero que|necesito que|tenes que|tienes que|por favor)\b/;
const QUESTION = /^(donde|que|cual|cuales|cuanto|cuantos|cuanta|cuantas|como|cuando|quien|quienes|por que|hay|tenemos|tengo|esta|estan|es|son|puedo|se puede|podes|puedes)\b/;
const PLAN = /\b(planific\w*|plan (de|para)|estrategia|cronograma|calendario|programacion|semana|mensual|campana)\b/;
const YES = /^(si|dale|ok|okay|listo|hacelo|haceselo|confirmo|adelante|de una|metele|perfecto|genial)\b[ ,.!]*(hacelo|dale|por favor|gracias|cargalo|cargala)?[ .!]*$/;
const OFFER = /(cargo|cargar|cargarlo|cargarla|cargue).{0,60}tarea|para que (la|lo) apruebes/;

/** @returns {{kind:'vacio'|'consulta'|'orden'|'planificacion'|'confirmacion', agents:string[], task:string, priority:'alta'|'normal'|'baja'}} */
export function classifyOrder(message, history = []) {
  const raw = String(message ?? '').trim();
  const t = norm(raw);
  if (t.length < 2) return { kind: 'vacio', agents: [], task: '', priority: 'normal' };
  const priority = /\b(urgente|ya mismo|cuanto antes|ahora mismo|hoy mismo)\b/.test(t) ? 'alta' : /\b(cuando puedas|sin apuro|mas adelante|no es urgente)\b/.test(t) ? 'baja' : 'normal';
  const named = NAMES.filter(([, re]) => re.test(t)).map(([id]) => id);

  // «sí, hacelo» solo vale si CENTRAL acababa de ofrecer cargar una tarea: la orden es el último pedido de la persona.
  if (t.length <= 40 && YES.test(t)) {
    const lastAgent = [...history].reverse().find((m) => m.sender === 'agente');
    if (lastAgent && OFFER.test(norm(lastAgent.body))) {
      const prev = [...history].reverse().find((m) => m.sender === 'persona' && ['orden', 'planificacion'].includes(classifyOrder(m.body).kind));
      if (prev) return { ...classifyOrder(prev.body), kind: 'confirmacion' };
    }
    return { kind: 'consulta', agents: [], task: '', priority };
  }

  const delegated = DELEGATE.test(t);
  const imperative = IMPERATIVE.test(t);
  const interrogative = raw.includes('?') || QUESTION.test(t);
  // «decile a Leandro si puede generar una campaña» es una orden aunque lleve forma de pregunta; «dónde veo los remitos» no lo es.
  const isOrder = delegated || (imperative && !interrogative);
  if (!isOrder) return { kind: 'consulta', agents: [], task: '', priority };

  const topic = TOPICS.find(([, re]) => re.test(t))?.[0];
  let agents = named.length ? named : [topic ?? 'central'];
  agents = [...new Set(agents)].filter((id) => Object.hasOwn(AGENTS, id));
  const task = raw.replace(/\s+/g, ' ').slice(0, 300);
  const kind = agents.length > 1 || PLAN.test(t) ? 'planificacion' : 'orden';
  return { kind, agents, task, priority };
}

const REPORT = /\b(informes?|reportes?|diagnosticos?)\b/;
const EXTERNAL = /\b(publica\w*|publique\w*|envia\w*|envie\w*|manda\w*|pagar?|compra\w*|gasta\w*|activa\w*|elimina\w*|borra\w*|cambia\w*|cambie\w*|actualiza\w*|actualice\w*|modifica\w*)\b/;
/** Orden de SOLO informes a varios profesionales nombrados: es preparación y no pide aprobación. Devuelve la parte de cada uno, o null. */
export function reportParts(order, message) {
  const t = norm(message);
  if (order.agents.length < 2 || !REPORT.test(t) || EXTERNAL.test(t)) return null;
  const clauses = String(message).split(/[;\n]|\.\s+/).map((c) => c.trim()).filter(Boolean);
  return order.agents.map((agent) => {
    const re = NAMES.find(([id]) => id === agent)?.[1];
    const own = re && clauses.find((c) => re.test(norm(c)) && REPORT.test(norm(c)));
    return { ...order, kind: 'orden', agents: [agent], task: (own ? own.replace(/^.*?:\s*(?=\p{Lu}\p{Ll}+,)/u, '') : delegatedTask(agent, order.task)).slice(0, 300) };
  });
}

/** Clave estable por agente + orden + día: la misma orden repetida el mismo día no crea otra tarea. */
export function orderKey(agent, task, day) {
  let h = 5381; const s = `${agent}|${norm(task)}|${day}`;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return `chat-${day}-${agent}-${h.toString(36)}`;
}

/** Lo que el chat afirma sale de lo que la base devolvió, nunca de lo que dijo la IA. */
export function orderReply({ kind, created, failed, unavailable, title }) {
  if (unavailable) return 'No tengo un agente disponible para eso, así que no cargué ninguna tarea.';
  if (failed) return `No pude cargar la tarea: ${failed}. No quedó registrada ninguna tarea.`;
  if (!created?.length) return 'No quedó registrada ninguna tarea.';
  const names = (list) => list.map((c) => AGENTS[c.agent]?.name ?? c.agent).join(', ');
  const fresh = created.filter((c) => c.isNew), old = created.filter((c) => !c.isNew);
  const id = (c) => String(c.id).slice(0, 8);
  if (kind === 'planificacion' && created.length > 1)
    return fresh.length
      ? `Armé la iniciativa «${title}» con ${created.length} tareas (${names(created)}). Está pendiente de tu aprobación en el Centro Digital; todavía no se ejecutó nada.`
      : `Esa iniciativa ya estaba cargada (${names(created)}); no creé otra.`;
  if (!fresh.length) return `Esa tarea ya estaba cargada para ${names(old)} (estado: ${old[0].status}, código ${id(old[0])}). No creé otra.`;
  const c = fresh[0];
  if (c.status === 'approved') return `Se la pedí a ${AGENTS[c.agent]?.name ?? c.agent}: «${c.task}» (código ${id(c)}). Es trabajo de preparación: no necesita tu aprobación y no publica, envía ni gasta.`;
  return `Cargué la tarea para ${AGENTS[c.agent]?.name ?? c.agent}: «${c.task}». Prioridad ${c.priority}. Quedó pendiente de tu aprobación en el Centro Digital (código ${id(c)}); todavía no se ejecutó nada.`;
}

/** Si la IA dice que cargó/creó una tarea y en este turno no existe ninguna, se advierte: no se deja una afirmación sin evidencia. */
const CLAIM = /\b(ya (lo|la) (cargo|cargue|creo|cree|deje|programe)|(lo|la) (cargo|cargue|cree|creo|programe|agende) como tarea|(cargue|cree|deje|programe|agende|asigne) (la|una|esa) tarea|tarea (cargada|creada|asignada))\b/;
export function scrubClaims(reply, hasEvidence) {
  const text = String(reply ?? '');
  if (hasEvidence || !CLAIM.test(norm(text))) return text;
  return `${text}\n\nAviso: no se cargó ninguna tarea. Para pedirla, escribí la orden directamente (por ejemplo «Leandro, preparar el banner…»).`;
}

// ── Seguimiento: el estado que CENTRAL informa sale de las tareas guardadas, nunca de la IA ──
const STATUS_QUERY = /\b(tareas?|ordenes?|pedidos?|encargos?|lo del? \w+)\b.*\b(estado|como va|como van|avance|pendientes?|termino|terminaron|listo|lista|ejecuto|aprobad\w+|rechazad\w+)\b|\b(como va|como van|que paso con|en que quedo|estado de)\b.*\b(tareas?|ordenes?|pedidos?|banner|campana|promo\w*|informe)\b/;
export const isStatusQuery = (text) => STATUS_QUERY.test(norm(text));
const LABEL = { pending_approval: 'pendiente de tu aprobación', proposed: 'pendiente de tu aprobación', approved: 'aprobada, lista para ejecutarse', running: 'en ejecución', in_progress: 'en ejecución', done: 'terminada', failed: 'con error', rejected: 'rechazada por vos', cancelled: 'cancelada' };
export function statusReply(rows) {
  if (!rows?.length) return 'No hay tareas registradas todavía.';
  const lines = rows.slice(0, 6).map((r) => {
    const who = AGENTS[r.agent]?.name ?? r.agent;
    const extra = r.status === 'failed' && r.error ? ` (${String(r.error).slice(0, 80)})` : '';
    return `• ${who}: «${String(r.task).slice(0, 70)}» — ${LABEL[r.status] ?? r.status}${extra} [${String(r.id).slice(0, 8)}]`;
  });
  return `Estas son las últimas tareas registradas:\n${lines.join('\n')}`;
}

/** Tarea propia de cada profesional en una orden con varios responsables: su parte, según su función (no la misma instrucción para todos). */
export function delegatedTask(agent, task) {
  const a = AGENTS[agent];
  return a ? `Tu parte (${a.role}): ${String(task).replace(/\s+/g, ' ')}`.slice(0, 300) : String(task).slice(0, 300);
}
