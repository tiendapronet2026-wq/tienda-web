import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDate } from "@/lib/utils";
import { createWorkOrder, moveWorkOrder } from "@/app/admin/actions/work-orders";
import { nextStatuses, PRIORITIES, STATUS_LABEL, type WorkOrderStatus } from "@/lib/work-orders/rules";

type Props = { searchParams: Promise<{ error?: string }> };
const field = "rounded-lg border border-border px-3 py-2 text-sm";
const ACTION: Partial<Record<WorkOrderStatus, string>> = { aprobada: "Aprobar", en_proceso: "Comenzar", completada: "Completar", cancelada: "Cancelar" };

export default async function WorkOrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [{ data: workOrders, error: loadError }, { data: orders }] = await Promise.all([
    supabase.from("work_orders").select("id,title,notes,priority,status,created_at,order_id").order("created_at", { ascending: false }).limit(200),
    supabase.from("orders").select("id,status,created_at").order("created_at", { ascending: false }).limit(50),
  ]);

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">Órdenes de trabajo</h1>
      <p className="mt-2 text-text-secondary">Tareas internas de producción y preparación. Nada arranca sin aprobación.</p>
      {error || loadError ? <p role="alert" className="mt-4 rounded-lg border border-border bg-surface p-3 text-sm">{error ?? "No se pudieron leer las órdenes."}</p> : null}
      <form action={createWorkOrder} className="mt-6 grid gap-3 rounded-[var(--radius-xl)] border border-border bg-surface p-4 sm:grid-cols-2">
        <input aria-label="Título" name="title" required minLength={3} maxLength={160} placeholder="Qué hay que hacer" className={field} />
        <select aria-label="Prioridad" name="priority" defaultValue="media" className={field}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
        <select aria-label="Pedido relacionado" name="order_id" defaultValue="" className={field}>
          <option value="">Sin pedido relacionado</option>
          {orders?.map((o) => <option key={o.id} value={o.id}>{`#${o.id.slice(0, 8)} · ${o.status} · ${formatDate(o.created_at)}`}</option>)}
        </select>
        <input aria-label="Notas" name="notes" maxLength={2000} placeholder="Notas (opcional)" className={field} />
        <button className="w-fit rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white">Crear orden</button>
      </form>
      {!workOrders?.length ? (
        <div className="mt-6"><EmptyState title="Sin órdenes de trabajo" description="Creá la primera para organizar la producción." /></div>
      ) : (
        <ul className="mt-6 space-y-3">
          {workOrders.map((w) => (
            <li key={w.id} className="rounded-[var(--radius-xl)] border border-border bg-surface p-4 shadow-[var(--shadow-sm)]">
              <p className="font-semibold">{w.title}</p>
              <p className="text-sm text-muted">{STATUS_LABEL[w.status as WorkOrderStatus]} · prioridad {w.priority} · {formatDate(w.created_at)}{w.order_id ? ` · pedido #${w.order_id.slice(0, 8)}` : ""}</p>
              {w.notes ? <p className="mt-1 text-sm text-text-secondary">{w.notes}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {nextStatuses(w.status).map((status) => (
                  <form key={status} action={moveWorkOrder}>
                    <input type="hidden" name="id" value={w.id} />
                    <input type="hidden" name="status" value={status} />
                    <button className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium">{ACTION[status]}</button>
                  </form>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
