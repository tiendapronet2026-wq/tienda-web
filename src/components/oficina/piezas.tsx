import type { ReactNode } from "react";

export const caja = "rounded-lg border border-border bg-surface";
export const campo =
  "mt-1 block min-h-11 w-full rounded-md border border-border-strong bg-background px-3 py-2 text-base text-foreground placeholder:text-muted sm:text-sm";
export const suave = "text-text-secondary";

export function Seccion({ titulo, bajada, children }: { titulo: string; bajada?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {bajada && <p className={`mt-1 max-w-2xl text-sm ${suave}`}>{bajada}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className={`${caja} p-4 text-sm ${suave}`}>{children}</p>;
}

export function SinDatos() {
  return (
    <p className="rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-foreground">
      No se pudieron leer los datos de la tienda, así que el equipo no informa nada. Falta aplicar la actualización de la base o tu cuenta no tiene permiso.
    </p>
  );
}
