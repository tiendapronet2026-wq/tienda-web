import "server-only";
import { createClient } from "@/lib/supabase/server";
import { loadBridgeTasksForPanel } from "@/lib/bridge/repository";
import { isTiendaProSupabaseConfigured } from "@/lib/platform/tenant-loader";
import { leerConexiones } from "./conexiones";
import { esRol, type Rol } from "./equipo";
import { informe, type FilaInforme, type TrabajoBreve } from "./informe";
import { revisar, type Foto } from "./revision";

export type Orden = { id: string; titulo: string; detalle: string; estado: string; rol: Rol | null; evidencia: string | null; resultado: string | null; creada: string };
export type Documento = {
  id: string; kind: "procedimiento" | "fuente" | "curso" | "decision"; role: string; title: string; summary: string; url: string | null;
  status: "propuesto" | "aprobado" | "retirado"; evidence: string | null; completed_at: string | null; created_at: string;
};

/** Lee con la sesión del operador: la base aplica los permisos. */
export async function cargarOficina() {
  const conexiones = leerConexiones();
  if (!isTiendaProSupabaseConfigured()) return { foto: null, conexiones, hallazgos: revisarSinFoto(), ordenes: [] as Orden[], documentos: [] as Documento[] };
  const db = await createClient();
  const [foto, tareas, documentos] = await Promise.all([
    db.rpc("office_snapshot"),
    loadBridgeTasksForPanel(100).catch(() => []),
    db.from("office_library").select("id, kind, role, title, summary, url, status, evidence, completed_at, created_at").neq("status", "retirado").order("title"),
  ]);
  const f = (foto.error ? null : foto.data) as Foto | null;
  const ordenes: Orden[] = tareas.flatMap((t) => {
    const o = (t.resources as { oficina?: { rol?: string; evidencia?: string } } | null)?.oficina;
    return o ? [{ id: t.id, titulo: t.title, detalle: t.instruction, estado: t.status, rol: esRol(o.rol) ? o.rol : null, evidencia: o.evidencia ?? null, resultado: t.result_report?.summary ?? null, creada: t.created_at }] : [];
  });
  return { foto: f, conexiones, hallazgos: f ? revisar(f, conexiones) : revisarSinFoto(), ordenes, documentos: (documentos.data ?? []) as Documento[] };
}

const revisarSinFoto = () => [] as ReturnType<typeof revisar>;

export type Trabajo = {
  id: string; role: string; kind: string; product_id: string | null; status: string; summary: string | null;
  evidence: { borrador?: string }; tool: string | null; finished_at: string | null; created_at: string;
  products: { name: string } | null;
};

export const COLUMNAS_TRABAJO = "id, role, kind, product_id, status, summary, evidence, tool, finished_at, created_at, products(name)";

/** Lo que hicieron las jornadas automáticas, lo más nuevo primero. */
export async function cargarTrabajo(): Promise<Trabajo[]> {
  if (!isTiendaProSupabaseConfigured()) return [];
  const { data } = await (await createClient()).from("office_work").select(COLUMNAS_TRABAJO).order("created_at", { ascending: false }).limit(60);
  return (data ?? []) as unknown as Trabajo[];
}

/** Base del informe: lo resuelto en 30 días y todo lo que sigue esperando. */
export async function cargarInforme(): Promise<FilaInforme[]> {
  if (!isTiendaProSupabaseConfigured()) return [];
  const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data } = await (await createClient()).from("office_work").select("role, status, finished_at, product_id, kind, created_at").gte("created_at", desde).limit(1000);
  return informe((data ?? []) as TrabajoBreve[], new Date());
}

export type PedidoIA = { id: string; role: string; purpose: string; messages: { content: string }[]; status: string; result: string | null; model: string | null; created_at: string };

/** Últimos pedidos a la IA y cuántos van hoy (día UTC, igual que el cupo gratuito). */
export async function cargarIA(): Promise<{ pedidos: PedidoIA[]; hoy: number; limite: number; activa: boolean }> {
  const db = await createClient();
  const dia = new Date().toISOString().slice(0, 10);
  const [pedidos, hoy, config] = await Promise.all([
    db.from("ai_jobs").select("id, role, purpose, messages, status, result, model, created_at").neq("purpose", "cliente").order("created_at", { ascending: false }).limit(12),
    db.from("ai_jobs").select("id", { count: "exact", head: true }).gte("created_at", `${dia}T00:00:00Z`),
    db.from("ai_config").select("enabled, daily_limit").maybeSingle(),
  ]);
  return { pedidos: (pedidos.data ?? []) as PedidoIA[], hoy: hoy.count ?? 0, limite: config.data?.daily_limit ?? 0, activa: Boolean(config.data?.enabled) };
}
