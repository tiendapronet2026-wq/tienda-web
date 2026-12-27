// CENTRAL · contacto con un cliente: arma el borrador y el contexto que se le transmite a Fernando.
// Función pura (sin red ni IA, costo cero): recibe datos ya leídos del ERP con la sesión y la RLS de quien ejecuta.
// No envía nada: el resultado es una propuesta que se aprueba en la Mesa de Decisiones; el contacto real lo hace Fernando.

const GOALS = {
  comercial: 'Contacto comercial',
  mantenimiento: 'Recordatorio de mantenimiento',
  posventa: 'Seguimiento posventa',
  recuperacion: 'Recuperación de cliente inactivo',
  promocion: 'Promoción o descuento',
  otro: 'Otro objetivo',
};

const first = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'cliente';
const dayFmt = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Argentina/Mendoza' });
const money = (c) => (Number(c) / 100).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

/** Vehículo mencionable en el mensaje: el primero registrado. */
export function vehicleLabel(vehicles) {
  const v = (vehicles ?? [])[0];
  return v ? ([v.make, v.model].filter(Boolean).join(' ') || v.plate || 'vehículo') : 'vehículo';
}

/** Mensajes internos de referencia (redacción de Fernando). Son borradores: no son plantillas oficiales de Meta. */
export function referenceMessage(goal, name, vehicle, service) {
  const n = first(name);
  if (goal === 'mantenimiento') {
    return `Hola, ${n}. Soy Fernando, de tu negocio.\n\nSe aproxima el momento de realizar el mantenimiento preventivo de los productos de tu ${vehicle}.\n\nTe recomendamos realizar la rotación, el balanceo y un control general para prolongar su vida útil.\n\n¿Querés que coordinemos un turno?`;
  }
  if (goal === 'posventa' && service === 'front_end') {
    return `Hola, ${n}. Soy Fernando, de tu negocio.\n\nQueríamos saber cómo está funcionando tu ${vehicle} después del servicio de tren delantero que realizamos.\n\n¿Está funcionando correctamente? ¿Notaste algún ruido o inconveniente?\n\nTambién nos gustaría que califiques nuestro servicio del 1 al 5.\n\nTu opinión es muy importante para nosotros.`;
  }
  if (goal === 'recuperacion') {
    return `Hola, ${n}. Soy Fernando, de tu negocio.\n\nHace un tiempo que no nos vemos y queríamos saber cómo anda tu ${vehicle}. Si necesitás un control o una revisión, coordinamos un turno cuando te quede cómodo.`;
  }
  if (goal === 'promocion') {
    return `Hola, ${n}. Soy Fernando, de tu negocio.\n\nTenemos una propuesta pensada para tu ${vehicle}. ¿Te cuento los detalles?`;
  }
  if (goal === 'posventa') {
    return `Hola, ${n}. Soy Fernando, de tu negocio.\n\nQueríamos saber cómo te fue con tu ${vehicle} después de la última visita. ¿Todo en orden?`;
  }
  return `Hola, ${n}. Soy Fernando, de tu negocio.\n\n¿En qué podemos ayudarte con tu ${vehicle}?`;
}

/**
 * ctx = { customer:{id,full_name,phone,whatsapp_opt_in}, vehicles:[{plate,make,model}], interactions:{at,kind}|null,
 *         sales:[{created_at,total_cents,status}], balanceCents:number|null, openQuotes:number, complaintsOpen:number }
 * request = { goal, output:'texto'|'imagen', instructions, service? }
 */
export function buildContactDraft(ctx, request) {
  const c = ctx?.customer;
  if (!c?.id) throw new Error('La tarea no indica un cliente válido.');
  const goal = GOALS[request.goal] ? request.goal : 'otro';
  const vehicles = ctx.vehicles ?? [];
  const sales = (ctx.sales ?? []).filter((s) => s.status === 'confirmed');
  const warnings = [];
  if (!c.whatsapp_opt_in) warnings.push('El cliente no tiene autorizado WhatsApp: no se puede contactar por ese canal sin su consentimiento.');
  if (!c.phone) warnings.push('El cliente no tiene teléfono cargado.');
  const blocked = ctx.complaintsOpen > 0 && (goal === 'promocion' || goal === 'comercial');
  if (blocked) warnings.push('Hay un reclamo pendiente: no corresponde enviar promociones hasta resolverlo.');
  if ((ctx.balanceCents ?? 0) > 0) warnings.push(`El cliente tiene deuda de ${money(ctx.balanceCents)}: revisar antes de ofrecer descuentos.`);

  const history = [
    ctx.interactions ? `Última interacción: ${dayFmt(ctx.interactions.at)} (${ctx.interactions.kind}).` : 'Sin interacciones registradas.',
    vehicles.length ? `Vehículos: ${vehicles.map((v) => [v.make, v.model, v.plate].filter(Boolean).join(' ')).join('; ')}.` : 'Sin vehículos registrados.',
    sales.length ? `Compras confirmadas: ${sales.length}; la última el ${dayFmt(sales[0].created_at)} por ${money(sales[0].total_cents)}.` : 'Sin compras confirmadas.',
    ctx.openQuotes > 0 ? `Presupuestos abiertos: ${ctx.openQuotes}.` : null,
  ].filter(Boolean);

  const draft = referenceMessage(goal, c.full_name, vehicleLabel(vehicles), request.service);
  const blocks = [request.output === 'imagen' ? `Pieza: imagen comercial acompañada del mensaje (la arma el área de diseño tras aprobarse).\n\n${draft}` : draft];
  if (request.instructions?.trim()) blocks.push(`Indicaciones de quien lo pidió: ${request.instructions.trim()}`);

  return {
    mode: 'local',
    reason: 'Borrador determinista con el historial del cliente; sin consumo de IA.',
    summary: `${GOALS[goal]} para ${c.full_name}${blocked ? ' (BLOQUEADO: reclamo pendiente)' : ''}`,
    items: [`Cliente: ${c.full_name} (${c.id})`, ...history, ...warnings.map((w) => `Atención: ${w}`),
      'Responsable del contacto: Fernando, tras la aprobación. No se envió nada.'],
    blocks,
  };
}
