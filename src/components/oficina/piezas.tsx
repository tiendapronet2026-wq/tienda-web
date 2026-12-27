import type { ReactNode } from "react";

export const caja = "rounded-lg border border-[#2a2f36] bg-[#14181d]";
export const campo =
  "mt-1 block min-h-11 w-full rounded-md border border-[#3a4049] bg-[#0f1114] px-3 py-2 text-base text-[#f3f0e8] placeholder:text-[#7d8591] sm:text-sm";
export const suave = "text-[#a8b0bc]";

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
    <p className="rounded-lg border border-amber-900/50 bg-amber-950/20 p-4 text-sm text-amber-100">
      No se pudieron leer los datos de la tienda, así que el equipo no informa nada. Falta aplicar la actualización de la base o tu cuenta no tiene permiso.
    </p>
  );
}
