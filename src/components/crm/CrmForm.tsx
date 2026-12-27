"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { CrmResultado } from "@/app/admin/actions/crm";

type Accion = (previo: CrmResultado, form: FormData) => Promise<CrmResultado>;

/** Formulario del CRM con aviso de resultado y botón bloqueado mientras guarda. */
export function CrmForm({
  accion,
  boton,
  children,
  className = "",
  secundario = false,
  deshabilitado = false,
}: {
  accion: Accion;
  boton: string;
  children: ReactNode;
  className?: string;
  secundario?: boolean;
  deshabilitado?: boolean;
}) {
  const [resultado, enviar, pendiente] = useActionState(accion, {});
  return (
    <form action={enviar} className={`space-y-3 ${className}`}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" variant={secundario ? "outline" : "primary"} disabled={pendiente || deshabilitado}>
          {pendiente ? "Guardando…" : boton}
        </Button>
        <p role="status" className={`text-sm ${resultado.error ? "text-error" : "text-success"}`}>
          {resultado.error ?? resultado.ok}
        </p>
      </div>
    </form>
  );
}
