import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { completarActividad } from "@/app/admin/actions/crm";
import { ETAPA_NOMBRE, fechaHora, type Etapa } from "@/lib/crm/reglas";

export const campo =
  "h-11 w-full rounded-[var(--radius-md)] border border-border bg-surface px-3 text-base text-foreground sm:text-sm";

export function Campo({ label, ...props }: { label: string } & ComponentProps<"input">) {
  return (
    <label className="block text-sm font-medium text-foreground">
      {label}
      <input {...props} className={`mt-1 ${campo}`} />
    </label>
  );
}

export function Panel({ titulo, children, className = "" }: { titulo: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[var(--radius-xl)] border border-border bg-surface p-5 ${className}`}>
      <h2 className="mb-4 text-base font-semibold text-foreground">{titulo}</h2>
      {children}
    </section>
  );
}

export function EtapaBadge({ etapa }: { etapa: Etapa }) {
  const tono = etapa === "perdida" ? "inactive" : etapa === "pagado" || etapa === "entregado" ? "available" : "beta";
  return <Badge tone={tono}>{ETAPA_NOMBRE[etapa]}</Badge>;
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

export type Actividad = {
  id: string;
  kind: string;
  body: string;
  due_at: string | null;
  done_at: string | null;
  created_at: string;
};

export function ActividadItem({ a, encabezado }: { a: Actividad; encabezado?: ReactNode }) {
  const pendiente = Boolean(a.due_at && !a.done_at);
  const vencida = pendiente && new Date(a.due_at!) < new Date();
  return (
    <li className="flex items-start justify-between gap-3 border-b border-border py-3 last:border-0">
      <div className="min-w-0 text-sm">
        {encabezado}
        <p className="whitespace-pre-wrap break-words text-foreground">{a.body}</p>
        <p className={`mt-1 text-xs ${vencida ? "font-semibold text-error" : "text-muted"}`}>
          {a.done_at
            ? `Hecho el ${fechaHora(a.done_at)}`
            : a.due_at
              ? `${vencida ? "Vencido desde el" : "Para el"} ${fechaHora(a.due_at)}`
              : fechaHora(a.created_at)}
        </p>
      </div>
      {pendiente && (
        <form action={completarActividad}>
          <input type="hidden" name="id" value={a.id} />
          <button className="h-9 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-brand-soft">Hecho</button>
        </form>
      )}
    </li>
  );
}
