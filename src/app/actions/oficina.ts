"use server";

import { revalidatePath } from "next/cache";
import { requireControlOperator } from "@/lib/bridge/control-operator-guard";
import { BRIDGE_PILOT_PROJECT_SLUG } from "@/lib/bridge/constants";
import { appendBridgeTaskEvent, getBridgeAdminClient, loadBridgeProjectBySlug, loadBridgeTaskByIdForPanel, updateBridgeTask } from "@/lib/bridge/repository";
import { requireControlOwner } from "@/lib/platform/control-owner-guard";
import { createClient } from "@/lib/supabase/server";
import { pedirIA, type MensajeIA } from "@/lib/ia";
import { autorizar } from "@/lib/oficina/autonomia";
import { cargarOficina } from "@/lib/oficina/datos";
import { EQUIPO, esRol, type Rol } from "@/lib/oficina/equipo";
import { claveDeTema, convocar, MAX_REUNIONES_POR_TEMA, reunir } from "@/lib/oficina/revision";

export type Resultado = { error?: string; ok?: string };

const texto = (f: FormData, campo: string, max: number) => String(f.get(campo) ?? "").trim().slice(0, max);
const GENERICO = "No se pudo guardar. Probá de nuevo.";
const refrescar = () => revalidatePath("/control/mm", "layout");

async function guardarOrden(usuario: string, rol: Rol, o: { titulo: string; detalle: string; clave: string; evidencia: string }): Promise<Resultado> {
  const permiso = autorizar(rol, "orden.crear");
  if (!permiso.permitido) return { error: "Este profesional no puede crear órdenes." };
  const proyecto = await loadBridgeProjectBySlug(BRIDGE_PILOT_PROJECT_SLUG);
  if (!proyecto) return { error: GENERICO };
  const db = getBridgeAdminClient();
  const abierta = await db
    .from("bridge_tasks")
    .select("id")
    .eq("resources->oficina->>clave", o.clave)
    .in("status", ["pending_approval", "approved", "dispatched", "running"])
    .limit(1);
  if (abierta.error) return { error: GENERICO };
  if (abierta.data.length) return { error: "Ya hay una orden abierta sobre esto." };
  const { data, error } = await db
    .from("bridge_tasks")
    .insert({
      project_id: proyecto.id, title: o.titulo, instruction: o.detalle, risk_class: "critical", status: "pending_approval",
      approval_required: true, source: "control_ui", created_by: usuario,
      resources: { oficina: { rol, clave: o.clave, evidencia: o.evidencia } },
    })
    .select("id")
    .single();
  if (error || !data) return { error: GENERICO };
  await appendBridgeTaskEvent({ taskId: data.id, eventType: "task.created", summary: `Orden propuesta por ${EQUIPO[rol].nombre}`, actor: usuario });
  refrescar();
  return { ok: "Orden enviada a la mesa de decisiones." };
}

/** El hallazgo se vuelve a calcular en el servidor: el formulario solo dice cuál. */
export async function ordenDesdeHallazgo(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOperator();
  if (!acceso.ok) return { error: acceso.error };
  const h = (await cargarOficina()).hallazgos.find((x) => x.clave === texto(form, "clave", 60));
  if (!h) return { error: "Esto ya está resuelto." };
  return guardarOrden(acceso.userId, h.rol, { titulo: h.accion, detalle: `${h.diagnostico}\nRiesgo: ${h.riesgo}.`, clave: h.clave, evidencia: h.evidencia });
}

export async function pedirAlProfesional(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOperator();
  if (!acceso.ok) return { error: acceso.error };
  const rol = texto(form, "rol", 20);
  const pedido = texto(form, "pedido", 1500);
  if (!esRol(rol)) return { error: "Elegí un profesional." };
  if (pedido.length < 12) return { error: "Contá un poco más qué necesitás." };
  return guardarOrden(acceso.userId, rol, { titulo: pedido.split("\n")[0].slice(0, 120), detalle: pedido, clave: `pedido:${claveDeTema(pedido)}`, evidencia: "Pedido hecho desde la oficina" });
}

export async function decidirOrden(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOwner();
  if (!acceso.ok) return { error: acceso.error };
  const id = texto(form, "id", 40);
  const decision = texto(form, "decision", 20);
  const { task } = await loadBridgeTaskByIdForPanel(id);
  if (!task || !(task.resources as { oficina?: unknown }).oficina) return { error: "La orden no existe." };

  if (decision === "aprobar" || decision === "rechazar") {
    if (task.status !== "pending_approval") return { error: "La orden ya fue decidida." };
    const si = decision === "aprobar";
    await updateBridgeTask(id, si
      ? { status: "approved", owner_approved_at: new Date().toISOString(), owner_approved_by: acceso.userId }
      : { status: "cancelled" },
    { eventType: si ? "task.approved" : "task.cancelled", summary: si ? "Aprobada en la mesa de decisiones" : "Rechazada en la mesa de decisiones", actor: acceso.userId });
    refrescar();
    return { ok: si ? "Aprobada." : "Rechazada." };
  }
  if (decision === "cerrar") {
    if (task.status !== "approved") return { error: "Solo se cierra una orden aprobada." };
    const evidencia = texto(form, "evidencia", 1000);
    if (evidencia.length < 10) return { error: "Escribí qué se hizo y cómo se comprobó." };
    await updateBridgeTask(id, { status: "completed", result_report: { summary: evidencia, trustLevel: "owner_verified" } },
      { eventType: "task.completed", summary: "Cerrada con evidencia", actor: acceso.userId });
    refrescar();
    return { ok: "Cerrada con evidencia." };
  }
  return { error: GENERICO };
}

export async function correrJornada(): Promise<Resultado> {
  const acceso = await requireControlOperator();
  if (!acceso.ok) return { error: acceso.error };
  const { data, error } = await (await createClient()).rpc("office_run", { p_origin: "manual" });
  if (error) return { error: "No se pudo correr la jornada. Probá de nuevo." };
  refrescar();
  const r = data as { resueltas?: number; ocupada?: boolean };
  if (r.ocupada) return { ok: "Ya hay una jornada en curso." };
  return { ok: r.resueltas ? `Jornada terminada: ${r.resueltas} tareas resueltas.` : "No había trabajo nuevo." };
}

export async function convocarReunion(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOperator();
  if (!acceso.ok) return { error: acceso.error };
  if (!autorizar("mente", "reunion.convocar").permitido) return { error: GENERICO };
  const tema = texto(form, "tema", 200);
  const objetivo = texto(form, "objetivo", 400);
  if (tema.length < 8 || objetivo.length < 8) return { error: "Escribí el tema y qué querés resolver." };

  const db = await createClient();
  const clave = claveDeTema(tema);
  const previas = await db.from("office_meetings").select("id", { count: "exact", head: true })
    .eq("topic_key", clave).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if (previas.error) return { error: GENERICO };
  if ((previas.count ?? 0) >= MAX_REUNIONES_POR_TEMA) return { error: "Este tema ya se trató dos veces hoy. Resolvé primero lo acordado." };

  const { foto, hallazgos } = await cargarOficina();
  if (!foto) return { error: "No hay datos para reunirse. Revisá la conexión con la base." };
  const participantes = convocar(`${tema} ${objetivo}`);
  const r = reunir(participantes, hallazgos);
  // FARO redacta el cierre con IA a partir de lo comprobado; si no hay IA queda el cierre por reglas.
  const cierre = await pedirIA({
    rol: "faro", proposito: "reunion",
    mensajes: [{ role: "user", content: `Cerrá esta reunión. Tema: ${tema}\nObjetivo: ${objetivo}\nAportes comprobados: ${JSON.stringify(r.aportes).slice(0, 1200)}\nDecí la conclusión y quién hace qué.` }],
  });
  if (cierre.ok) r.conclusion = cierre.texto.slice(0, 1500);
  const { error } = await db.from("office_meetings").insert({
    topic: tema, topic_key: clave, objective: objetivo, participants: participantes, contributions: r.aportes, conclusion: r.conclusion, status: r.estado, created_by: acceso.userId,
  });
  if (error) return { error: GENERICO };
  refrescar();
  return { ok: r.conclusion };
}

export async function proponerDocumento(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOperator();
  if (!acceso.ok) return { error: acceso.error };
  const kind = texto(form, "kind", 20);
  const role = texto(form, "role", 20);
  const title = texto(form, "title", 200);
  const url = texto(form, "url", 500);
  if (!["procedimiento", "fuente", "curso", "decision"].includes(kind) || !esRol(role)) return { error: "Elegí el tipo y el área." };
  if (title.length < 4) return { error: "Escribí un título." };
  if (url && !url.startsWith("https://")) return { error: "El enlace tiene que empezar con https://" };
  const { error } = await (await createClient()).from("office_library")
    .insert({ kind, role, title, summary: texto(form, "summary", 4000), url: url || null, created_by: acceso.userId });
  if (error) return { error: error.code === "23505" ? "Ya existe un documento con ese título." : GENERICO };
  refrescar();
  return { ok: "Propuesto. Queda pendiente de aprobación." };
}

export async function decidirDocumento(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOwner();
  if (!acceso.ok) return { error: acceso.error };
  const decision = texto(form, "decision", 20);
  const ahora = new Date().toISOString();
  const evidencia = texto(form, "evidencia", 1000);
  if (decision === "completar" && evidencia.length < 10) return { error: "Escribí qué se aprendió o qué procedimiento salió de ahí." };
  const cambio = decision === "aprobar" ? { status: "aprobado", approved_by: acceso.userId, approved_at: ahora }
    : decision === "retirar" ? { status: "retirado" }
      : decision === "completar" ? { completed_at: ahora, evidence: evidencia } : null;
  if (!cambio) return { error: GENERICO };
  const { data, error } = await acceso.supabase.from("office_library").update(cambio).eq("id", texto(form, "id", 40)).select("id");
  if (error || !data?.length) return { error: GENERICO };
  refrescar();
  return { ok: "Guardado." };
}

const AVISO = { apagada: "La IA está apagada.", cuota: "Se llegó al cupo gratuito de hoy. Probá mañana.", error: "La IA no respondió. Probá de nuevo." };

/** Conversación con FARO o con un profesional, con su historial reciente. */
export async function consultarEquipo(_: Resultado, form: FormData): Promise<Resultado> {
  const acceso = await requireControlOperator();
  if (!acceso.ok) return { error: acceso.error };
  const rol = texto(form, "rol", 20);
  const pregunta = texto(form, "pregunta", 1500);
  if (rol !== "direccion" && !esRol(rol)) return { error: "Elegí con quién hablar." };
  if (pregunta.length < 3) return { error: "Escribí tu pregunta." };
  const { data } = await (await createClient()).from("ai_jobs").select("messages, result")
    .eq("role", rol).eq("purpose", "consulta").eq("status", "hecho").order("created_at", { ascending: false }).limit(3);
  const historia: MensajeIA[] = ((data ?? []) as { messages: MensajeIA[]; result: string }[]).reverse()
    .flatMap((j) => [j.messages[j.messages.length - 1], { role: "assistant" as const, content: j.result }]);
  const r = await pedirIA({ rol, mensajes: [...historia, { role: "user", content: pregunta }] });
  refrescar();
  return r.ok ? { ok: "Respondido. La respuesta está abajo." } : { error: AVISO[r.motivo] };
}
