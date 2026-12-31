import { convocarReunion } from "@/app/actions/oficina";
import { StatusPill } from "@/components/mm-control/StatusPill";
import { Formulario } from "@/components/oficina/Formulario";
import { caja, campo, Seccion, suave, Vacio } from "@/components/oficina/piezas";
import { fechaHora } from "@/lib/crm/reglas";
import { EQUIPO, esRol } from "@/lib/oficina/equipo";
import type { Aporte } from "@/lib/oficina/revision";
import { isTiendaProSupabaseConfigured } from "@/lib/platform/tenant-loader";
import { createClient } from "@/lib/supabase/server";

type Reunion = { id: string; topic: string; objective: string; contributions: Aporte[]; conclusion: string; status: string; created_at: string };

export default async function ReunionesPage() {
  const { data, error } = isTiendaProSupabaseConfigured()
    ? await (await createClient()).from("office_meetings").select("id, topic, objective, contributions, conclusion, status, created_at").order("created_at", { ascending: false }).limit(20)
    : { data: [], error: null };
  const reuniones = (data ?? []) as Reunion[];

  return (
    <div className="space-y-10">
      <Seccion titulo="Convocar una reunión" bajada="La Dirección General elige a los profesionales según el tema. Cada uno aporta una sola vez, con datos de la tienda, y la reunión cierra con una conclusión.">
        <div className={`${caja} max-w-2xl p-4`}>
          <Formulario accion={convocarReunion} boton="Convocar">
            <label className="block text-sm">Tema<input name="tema" required minLength={8} maxLength={200} placeholder="Lanzamiento del primer producto" className={campo} /></label>
            <label className="block text-sm">Qué querés resolver<input name="objetivo" required minLength={8} maxLength={400} placeholder="Qué falta para poder venderlo" className={campo} /></label>
          </Formulario>
        </div>
      </Seccion>
      <Seccion titulo="Reuniones anteriores">
        {error ? <Vacio>No se pudieron leer las reuniones.</Vacio> : !reuniones.length ? <Vacio>Todavía no hubo reuniones.</Vacio> : (
          <ul className="space-y-3">
            {reuniones.map((r) => (
              <li key={r.id}>
                <details className={`${caja} p-4`}>
                  <summary className="cursor-pointer">
                    <span className="font-medium">{r.topic}</span>{" "}
                    <StatusPill label={r.status === "concluida" ? "Concluida" : "Sin resultado"} tone={r.status === "concluida" ? "ok" : "muted"} />
                    <span className={`mt-1 block text-sm ${suave}`}>{r.conclusion} {fechaHora(r.created_at)}</span>
                  </summary>
                  <ul className="mt-4 space-y-3 border-t border-[#2a2f36] pt-4 text-sm">
                    {r.contributions.map((a) => (
                      <li key={a.rol}>
                        <p className="font-semibold">{esRol(a.rol) ? EQUIPO[a.rol].nombre : a.rol}</p>
                        {a.hallazgos.length ? a.hallazgos.map((h) => <p key={h.clave} className={suave}>{h.diagnostico} {h.accion}.</p>) : <p className={suave}>Sin hallazgos. Revisó: {a.revisado.toLowerCase()}.</p>}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Seccion>
    </div>
  );
}
