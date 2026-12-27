"use client";

import { useActionState, type ReactNode } from "react";
import type { Resultado } from "@/app/actions/oficina";

type Accion = (previo: Resultado, form: FormData) => Promise<Resultado>;

export function Formulario({ accion, boton, children, discreto = false }: { accion: Accion; boton: string; children?: ReactNode; discreto?: boolean }) {
  const [r, enviar, pendiente] = useActionState(accion, {});
  return (
    <form action={enviar} className="space-y-3">
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={pendiente}
          className={`min-h-11 rounded-md px-4 text-sm font-semibold transition-colors disabled:opacity-60 ${
            discreto ? "border border-[#3a4049] text-[#f3f0e8] hover:border-amber-500/70" : "bg-amber-400 text-[#16130a] hover:bg-amber-300"
          }`}
        >
          {pendiente ? "Guardando…" : boton}
        </button>
        <p role="status" className={`text-sm ${r.error ? "text-red-300" : "text-emerald-300"}`}>{r.error ?? r.ok}</p>
      </div>
    </form>
  );
}
