// Mismas transiciones que exige la base (trigger work_order_guard).
export const PRIORITIES = ["alta", "media", "baja"] as const;
export const STATUS_LABEL = {
  pendiente: "Pendiente de aprobación",
  aprobada: "Aprobada",
  en_proceso: "En proceso",
  completada: "Completada",
  cancelada: "Cancelada",
} as const;
export type WorkOrderStatus = keyof typeof STATUS_LABEL;

const NEXT: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  pendiente: ["aprobada", "cancelada"],
  aprobada: ["en_proceso", "cancelada"],
  en_proceso: ["completada", "cancelada"],
  completada: [],
  cancelada: [],
};

export const nextStatuses = (status: string): WorkOrderStatus[] => NEXT[status as WorkOrderStatus] ?? [];

export function parseWorkOrder(form: FormData) {
  const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
  const title = text("title", 160);
  const priority = text("priority", 10);
  const orderId = text("order_id", 50);
  if (title.length < 3) return { error: "El título necesita al menos 3 letras." } as const;
  if (!(PRIORITIES as readonly string[]).includes(priority)) return { error: "Prioridad inválida." } as const;
  if (orderId && !/^[0-9a-f-]{36}$/i.test(orderId)) return { error: "Pedido inválido." } as const;
  return { value: { title, priority, order_id: orderId || null, notes: text("notes", 2000) || null } } as const;
}
