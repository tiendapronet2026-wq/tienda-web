import Link from "next/link";
import { consultarEquipo, correrJornada, ordenDesdeHallazgo, pedirAlProfesional } from "@/app/actions/oficina";
import { StatusPill } from "@/components/mm-control/StatusPill";
import { Formulario } from "@/components/oficina/Formulario";
import { Modal } from "@/components/oficina/Modal";
import { ListaTrabajo } from "@/components/oficina/Trabajo";
import { caja, campo, Seccion, SinDatos, suave, Vacio } from "@/components/oficina/piezas";
import { fechaHora } from "@/lib/crm/reglas";
import { AUTONOMIA, nivelDe } from "@/lib/oficina/autonomia";
import { cargarIA, cargarInforme, cargarOficina, cargarTrabajo } from "@/lib/oficina/datos";
import { EQUIPO, esRol, ROLES } from "@/lib/oficina/equipo";
import { ESTADO_NOMBRE, estadoDe, type Estado } from "@/lib/oficina/revision";

const TONO: Record<Estado, "ok" | "warn" | "muted" | "read"> = {
  esperando_aprobacion: "warn", trabajando: "ok", con_novedades: "read", en_formacion: "muted", disponible: "ok", desconocido: "muted",
};

export default async function OficinaPage() {
  const [{ foto, hallazgos, ordenes, documentos }, trabajo, filas, ia] = await Promise.all([cargarOficina(), cargarTrabajo(), cargarInforme(), cargarIA()]);
  const abiertas = new Set(ordenes.filter((o) => ["pending_approval", "approved"].includes(o.estado)).map((o) => o.titulo));
  const esperan = ordenes.filter((o) => o.estado === "pending_approval").length;

  return (
    <div className="space-y-10">
      {foto ? (
        <Seccion titulo="Informe de hoy" bajada={`Cifras comprobadas de la tienda. Actualizado: ${fechaHora(foto.medido_en)}`}>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[#2a2f36] bg-[#2a2f36] lg:grid-cols-4">
            {[
              ["Consultas en 30 días", foto.consultas_30d],
              ["Ventas en 30 días", foto.ventas_30d],
              ["Cobrado en 30 días", Number(foto.cobrado_30d).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })],
              ["Productos a la venta", foto.digitales_activos],
            ].map(([nombre, valor]) => (
              <div key={nombre} className="bg-[#14181d] p-4">
                <dt className={`text-sm ${suave}`}>{nombre}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>
        </Seccion>
      ) : (
        <SinDatos />
      )}

      {foto && (
        <Seccion titulo="Para resolver" bajada="Cada punto sale de un dato comprobado. Al crear una orden, pasa a tu mesa de decisiones.">
          {esperan > 0 && (
            <Link href="/control/mm/decisiones" className="mb-4 inline-flex min-h-11 items-center font-semibold text-amber-300 hover:underline">
              {esperan === 1 ? "1 orden espera tu decisión" : `${esperan} órdenes esperan tu decisión`}
            </Link>
          )}
          {hallazgos.length ? (
            <ul className={`${caja} divide-y divide-[#2a2f36]`}>
              {hallazgos.map((h) => (
                <li key={h.clave} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="font-medium">{h.diagnostico}</p>
                    <p className={`mt-1 text-sm ${suave}`}>{h.accion}.</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#a8b0bc]">
                      <StatusPill label={`Prioridad ${h.prioridad}`} tone={h.prioridad === "alta" ? "err" : h.prioridad === "media" ? "warn" : "muted"} />
                      {EQUIPO[h.rol].nombre}. {h.evidencia}.
                    </p>
                  </div>
                  {abiertas.has(h.accion) ? (
                    <span className={`text-sm ${suave}`}>Con orden abierta</span>
                  ) : (
                    <Formulario accion={ordenDesdeHallazgo} boton="Crear orden" discreto>
                      <input type="hidden" name="clave" value={h.clave} />
                    </Formulario>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Vacio>No hay nada pendiente con los datos actuales.</Vacio>
          )}
        </Seccion>
      )}

      <Seccion titulo="Trabajo hecho" bajada="Las jornadas corren solas cada diez minutos en la nube. Las comprobaciones salen de los datos de la tienda; los borradores los redacta la IA gratuita.">
        <Formulario accion={correrJornada} boton="Correr ahora" discreto />
        <div className={`${caja} mt-3 px-4`}>
          {trabajo.length ? <ListaTrabajo trabajo={trabajo.slice(0, 15)} conProducto /> : <p className={`py-4 text-sm ${suave}`}>Todavía no corrió ninguna jornada.</p>}
        </div>
      </Seccion>

      {filas.length > 0 && (
        <Seccion titulo="Informe de trabajo" bajada="Tareas resueltas por las jornadas. La última columna es lo que todavía espera un dato o una herramienta, de los últimos 30 días.">
          <div className={`${caja} overflow-x-auto`}>
            <table className="w-full text-left text-sm tabular-nums">
              <thead className={suave}>
                <tr>{["Profesional", "Hoy", "7 días", "30 días", "Esperan"].map((c) => <th key={c} scope="col" className="p-3 font-medium">{c}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#2a2f36]">
                {filas.map((x) => (
                  <tr key={x.role}>
                    <th scope="row" className="p-3 font-medium">{esRol(x.role) ? EQUIPO[x.role].nombre : x.role}</th>
                    {[...x.hechas, x.pendientes].map((n, i) => <td key={i} className="p-3">{n}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>
      )}

      <Seccion titulo="Hablar con el equipo" bajada={ia.activa ? `IA gratuita de Cloudflare. Pedidos de hoy: ${ia.hoy} de ${ia.limite}. Proponen y redactan; no cambian precios, cobran ni publican.` : "La IA todavía no está activa."}>
        <Formulario accion={consultarEquipo} boton="Preguntar">
          <label className="block text-sm">Con quién
            <select name="rol" className={campo}>
              <option value="direccion">FARO · Dirección General</option>
              {ROLES.map((r) => <option key={r} value={r}>{EQUIPO[r].nombre}</option>)}
            </select>
          </label>
          <label className="block text-sm">Pregunta o encargo<textarea name="pregunta" rows={3} maxLength={1500} required className={campo} /></label>
        </Formulario>
        {ia.pedidos.length > 0 && (
          <ul className={`${caja} mt-4 divide-y divide-[#2a2f36] text-sm`}>
            {ia.pedidos.map((p) => (
              <li key={p.id} className="p-4">
                <p className="font-medium">{esRol(p.role) ? EQUIPO[p.role].nombre : "FARO"}<span className={`font-normal ${suave}`}>, {fechaHora(p.created_at)}</span></p>
                <p className={`mt-1 line-clamp-2 ${suave}`}>{p.messages[p.messages.length - 1]?.content}</p>
                <p className="mt-2 whitespace-pre-line">{p.result ?? (p.status === "error" ? "No respondió." : "En espera.")}</p>
                {p.model && <p className={`mt-1 text-xs ${suave}`}>Modelo: {p.model}</p>}
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <Seccion titulo="Profesionales" bajada="Tocá uno para ver qué encontró, qué puede hacer y dejarle un pedido.">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ROLES.map((rol) => {
            const p = EQUIPO[rol];
            const mios = hallazgos.filter((h) => h.rol === rol);
            const cursos = documentos.filter((d) => d.kind === "curso" && d.role === rol && d.status === "aprobado");
            const estado = estadoDe(rol, {
              hayDatos: Boolean(foto), hallazgos, formacionPendiente: cursos.filter((c) => !c.completed_at).length,
              ordenes: ordenes.map((o) => ({ rol: o.rol, estado: o.estado })),
            });
            const suyas = ordenes.filter((o) => o.rol === rol).slice(0, 4);
            return (
              <li key={rol}>
                <Modal
                  titulo={p.nombre}
                  disparador={
                    <span className={`${caja} flex h-full flex-col gap-3 p-4 transition-colors hover:border-amber-500/60`}>
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-semibold">{p.nombre}</span>
                        <StatusPill label={ESTADO_NOMBRE[estado]} tone={TONO[estado]} />
                      </span>
                      <span className={`text-sm ${suave}`}>{p.especialidad}</span>
                    </span>
                  }
                >
                  <div className="space-y-5 text-sm">
                    <p className={suave}>{p.personalidad} {p.especialidad}</p>
                    <div>
                      <h3 className="font-semibold">Qué encontró</h3>
                      {!foto ? <p className={`mt-1 ${suave}`}>Sin datos para revisar.</p>
                        : mios.length ? <ul className="mt-1 space-y-1">{mios.map((h) => <li key={h.clave}>{h.diagnostico}</li>)}</ul>
                          : <p className={`mt-1 ${suave}`}>Sin novedades. Revisó: {p.revisa.toLowerCase()}.</p>}
                    </div>
                    {suyas.length > 0 && (
                      <div>
                        <h3 className="font-semibold">Conversación de trabajo</h3>
                        <ul className="mt-2 space-y-2">
                          {suyas.map((o) => (
                            <li key={o.id} className="rounded-md bg-[#0f1114] p-3">
                              <p>{o.titulo}</p>
                              <p className={`mt-1 text-xs ${suave}`}>{ORDEN_ESTADO[o.estado] ?? o.estado}, {fechaHora(o.creada)}</p>
                              {o.resultado && <p className="mt-2 border-l-2 border-emerald-700 pl-3">{o.resultado}</p>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <Formulario accion={pedirAlProfesional} boton="Enviar pedido">
                      <input type="hidden" name="rol" value={rol} />
                      <label className="block font-semibold">
                        Dejale un pedido
                        <textarea name="pedido" rows={3} required minLength={12} maxLength={1500} className={campo} />
                      </label>
                    </Formulario>
                    <div>
                      <h3 className="font-semibold">Qué puede hacer</h3>
                      <p className={`mt-1 ${suave}`}>
                        {[...new Set(p.acciones.map(nivelDe))].sort().map((x) => AUTONOMIA[x]).join(", ")}. Enviar mensajes, publicar, anunciar o devolver dinero siempre pide tu aprobación.
                      </p>
                      <p className={`mt-1 ${suave}`}>Se evalúa por: {p.indicador.toLowerCase()}. Etapa {p.etapa}.</p>
                    </div>
                    {cursos.length > 0 && (
                      <div>
                        <h3 className="font-semibold">Formación</h3>
                        <ul className={`mt-1 space-y-1 ${suave}`}>{cursos.map((c) => <li key={c.id}>{c.title}: {c.completed_at ? "cumplida" : "pendiente"}</li>)}</ul>
                      </div>
                    )}
                  </div>
                </Modal>
              </li>
            );
          })}
        </ul>
      </Seccion>
    </div>
  );
}

const ORDEN_ESTADO: Record<string, string> = {
  pending_approval: "Espera tu decisión", approved: "Aprobada", completed: "Cerrada con evidencia", cancelled: "Rechazada",
};
