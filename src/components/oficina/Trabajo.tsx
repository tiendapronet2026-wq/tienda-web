import { fechaHora } from "@/lib/crm/reglas";
import { COLUMNAS_TRABAJO, type Trabajo } from "@/lib/oficina/datos";
import { EQUIPO, esRol } from "@/lib/oficina/equipo";
import { createClient } from "@/lib/supabase/server";

const ESTADO: Record<string, string> = {
  pendiente: "En cola", hecho: "Hecho", falta_dato: "Falta un dato", sin_herramienta: "Sin herramienta", error: "No se pudo",
};
const TAREA: Record<string, string> = {
  archivos: "Revisar archivos", integridad: "Comprobar integridad", derechos: "Derechos de venta", clasificacion: "Clasificar",
  mercado: "Investigar el mercado", precio: "Analizar el precio", rentabilidad: "Rentabilidad", descripcion: "Descripción comercial",
  imagenes: "Imágenes", publicaciones: "Publicaciones", lanzamiento: "Lanzamiento", diario: "Ronda diaria",
};

/** Lista de tareas con quién, cuándo, con qué y el resultado. Usa las clases del tema que la contiene. */
export function ListaTrabajo({ trabajo, conProducto = false }: { trabajo: Trabajo[]; conProducto?: boolean }) {
  return (
    <ul className="divide-y divide-current/10 text-sm">
      {trabajo.map((t) => (
        <li key={t.id} className="py-3">
          <p className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium">{TAREA[t.kind] ?? t.kind}{conProducto && t.products ? `: ${t.products.name}` : ""}</span>
            <span className="text-xs opacity-75">{ESTADO[t.status] ?? t.status}</span>
          </p>
          {t.summary && <p className="mt-1">{t.summary}</p>}
          {t.evidence?.borrador && (
            <details className="mt-1">
              <summary className="min-h-11 cursor-pointer py-2">Ver borrador</summary>
              <p className="whitespace-pre-line rounded-md border border-current/15 p-3">{t.evidence.borrador}</p>
            </details>
          )}
          <p className="mt-1 text-xs opacity-60">
            {esRol(t.role) ? EQUIPO[t.role].nombre : t.role}
            {t.finished_at ? `, ${fechaHora(t.finished_at)}` : ""}{t.tool ? `, con ${t.tool}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Para la ficha del producto: lo último que hizo el equipo sobre él. */
export async function EquipoProducto({ productId }: { productId: string }) {
  const { data, error } = await (await createClient())
    .from("office_work").select(COLUMNAS_TRABAJO).eq("product_id", productId).order("created_at", { ascending: false }).limit(50);
  if (error) return <p className="text-sm">No se pudo leer el trabajo del equipo.</p>;
  const ultimas = new Map<string, Trabajo>();
  for (const t of (data ?? []) as unknown as Trabajo[]) if (!ultimas.has(t.kind)) ultimas.set(t.kind, t);
  return ultimas.size
    ? <ListaTrabajo trabajo={[...ultimas.values()]} />
    : <p className="text-sm">El equipo toma los productos nuevos en menos de diez minutos.</p>;
}
