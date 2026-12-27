export const ETAPAS = ["consulta", "interesado", "pedido", "pagado", "entregado", "perdida"] as const;
export type Etapa = (typeof ETAPAS)[number];

export const ETAPA_NOMBRE: Record<Etapa, string> = {
  consulta: "Consulta",
  interesado: "Interesado",
  pedido: "Pedido",
  pagado: "Pagado",
  entregado: "Entregado",
  perdida: "Perdida",
};

export const CANAL_NOMBRE: Record<string, string> = {
  whatsapp_business: "WhatsApp",
  facebook_messenger: "Facebook",
  web: "Web",
  manual: "Carga manual",
};

export const CONVERSACION_ESTADO: Record<string, string> = {
  new: "Nueva",
  interested: "Interesado",
  checkout_sent: "Enlace enviado",
  purchased: "Compró",
  handoff: "Espera respuesta",
  closed: "Cerrada",
};

export const PEDIDO_ESTADO: Record<string, string> = {
  pending: "Pendiente",
  awaiting_payment: "Espera pago",
  paid: "Pagado",
  preparing: "En preparación",
  ready: "Listo",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
  refunded: "Devuelto",
};

/**
 * A mano solo se califica o se descarta. Pedido, pagado y entregado
 * salen del pedido real, para que el CRM no muestre ventas que no existen.
 */
export function cambioManualPermitido(actual: Etapa, nueva: string, tienePedido: boolean): boolean {
  if (tienePedido) return false;
  return ["consulta", "interesado", "perdida"].includes(nueva) && nueva !== actual;
}

const VENTANA_MS = 24 * 60 * 60 * 1000;

/** Meta solo admite texto libre dentro de las 24 horas del último mensaje del cliente. */
export function dentroDeVentana(ultimoEntrante: string | null | undefined, ahora = Date.now()): boolean {
  if (!ultimoEntrante) return false;
  const t = Date.parse(ultimoEntrante);
  return Number.isFinite(t) && t <= ahora + 60_000 && ahora - t < VENTANA_MS;
}

/** Horas enteras que quedan para responder sin costo; 0 si es menos de una o ya venció. */
export function horasDeVentana(ultimoEntrante: string | null | undefined, ahora = Date.now()): number {
  if (!dentroDeVentana(ultimoEntrante, ahora)) return 0;
  return Math.max(0, Math.floor((VENTANA_MS - (ahora - Date.parse(ultimoEntrante as string))) / 3_600_000));
}

export function nombreContacto(c: { full_name?: string | null; phone?: string | null; email?: string | null; source?: string | null } | null | undefined): string {
  return c?.full_name?.trim() || c?.phone || c?.email || `Contacto de ${CANAL_NOMBRE[c?.source ?? ""] ?? "origen desconocido"}`;
}

/** Término seguro para un filtro `or` de PostgREST. */
export function terminoBusqueda(q: string | undefined): string {
  return (q ?? "").replace(/[^\p{L}\p{N}@.+_\- ]/gu, "").trim().slice(0, 80);
}

export function fechaHora(valor: string | null | undefined): string {
  return valor
    ? new Date(valor).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" })
    : "—";
}
