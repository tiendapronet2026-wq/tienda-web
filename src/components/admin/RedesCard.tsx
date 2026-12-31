"use client";

import { useState, useTransition } from "react";
import { adminComprobarRedes, adminPublicarEnRedes } from "@/app/admin/actions/redes";

export function RedesCard() {
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const [destino, setDestino] = useState("facebook");

  const campo = "mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm";
  const boton = "rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

  return (
    <section className="mt-10 rounded-[var(--radius-xl)] border border-border p-5">
      <h2 className="text-lg font-semibold text-foreground">Facebook e Instagram</h2>
      <p className="mt-2 text-sm text-muted">Publicaciones sin pauta. Lo que publiques queda visible para cualquiera.</p>
      <button
        type="button"
        disabled={pendiente}
        className={`mt-4 ${boton}`}
        onClick={() =>
          iniciar(async () => {
            const r = await adminComprobarRedes();
            setAviso(r.data ? `Conectado: página ${r.data.pagina}, Instagram ${r.data.instagram ?? "sin conectar"}. No se publicó nada.` : (r.error ?? null));
          })
        }
      >
        Comprobar conexión
      </button>

      <form
        className="mt-6 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const cuando = String(f.get("cuando") ?? "");
          if (!window.confirm(cuando ? "¿Programar esta publicación?" : "¿Publicar ahora? Se ve en público.")) return;
          iniciar(async () => {
            const r = await adminPublicarEnRedes({
              destino,
              texto: String(f.get("texto") ?? ""),
              imagenUrl: String(f.get("imagen") ?? ""),
              programarPara: cuando ? new Date(cuando).toISOString() : "",
            });
            setAviso(r.data ? (cuando ? "Publicación programada." : "Publicación enviada.") : (r.error ?? null));
          });
        }}
      >
        <label className="text-sm">
          Destino
          <select className={campo} value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
          </select>
        </label>
        <label className="text-sm">
          Texto
          <textarea name="texto" required rows={4} className={campo} />
        </label>
        <label className="text-sm">
          Imagen (dirección https){destino === "facebook" && ", opcional"}
          <input name="imagen" type="url" required={destino === "instagram"} className={campo} />
        </label>
        {destino === "facebook" && (
          <label className="text-sm">
            Programar para (opcional)
            <input name="cuando" type="datetime-local" className={campo} />
          </label>
        )}
        <button type="submit" disabled={pendiente} className={`justify-self-start ${boton}`}>
          {pendiente ? "Enviando…" : "Publicar"}
        </button>
      </form>
      {aviso && <p role="status" className="mt-3 text-sm">{aviso}</p>}
    </section>
  );
}
