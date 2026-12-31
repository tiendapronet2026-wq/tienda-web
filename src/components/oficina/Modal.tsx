"use client";

import { useRef, type ReactNode } from "react";

/** Diálogo nativo: foco, Escape y lectores de pantalla resueltos por el navegador. */
export function Modal({ titulo, disparador, children }: { titulo: string; disparador: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} aria-haspopup="dialog" className="block w-full text-left">
        {disparador}
      </button>
      <dialog
        ref={ref}
        aria-label={titulo}
        onClick={(e) => e.target === ref.current && ref.current?.close()}
        className="m-auto max-h-[88dvh] w-[min(40rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-border bg-surface p-0 text-foreground backdrop:bg-black/50"
      >
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-xl font-semibold">{titulo}</h2>
            <button type="button" onClick={() => ref.current?.close()} className="min-h-11 shrink-0 rounded-md px-3 text-sm text-text-secondary hover:text-foreground">
              Cerrar
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
