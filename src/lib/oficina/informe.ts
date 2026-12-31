export type FilaInforme = { role: string; hechas: [number, number, number]; pendientes: number };

export type TrabajoBreve = { role: string; status: string; finished_at: string | null; product_id?: string | null; kind?: string; created_at?: string };

const DIA = 86_400_000;

/** Tareas resueltas hoy, en 7 y en 30 días por profesional, y lo que sigue esperando. Sin trabajo no hay fila. */
export function informe(trabajo: TrabajoBreve[], ahora: Date): FilaInforme[] {
  const dia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  const filas = new Map<string, FilaInforme>();
  // De cada tarea de un producto solo espera la versión más nueva; las anteriores quedaron superadas.
  const vigentes = new Map<string, string>();
  for (const t of trabajo) {
    const k = `${t.product_id}:${t.kind}`;
    if (t.product_id && t.created_at && t.created_at > (vigentes.get(k) ?? "")) vigentes.set(k, t.created_at);
  }
  for (const t of trabajo) {
    const fila = filas.get(t.role) ?? { role: t.role, hechas: [0, 0, 0], pendientes: 0 };
    filas.set(t.role, fila);
    const superada = Boolean(t.product_id && t.created_at && t.created_at < (vigentes.get(`${t.product_id}:${t.kind}`) ?? ""));
    if (t.status !== "hecho" && !superada) fila.pendientes++;
    if (t.status !== "hecho" || !t.finished_at) continue;
    const fin = new Date(t.finished_at);
    const antiguedad = ahora.getTime() - fin.getTime();
    if (dia(fin) === dia(ahora)) fila.hechas[0]++;
    if (antiguedad <= 7 * DIA) fila.hechas[1]++;
    if (antiguedad <= 30 * DIA) fila.hechas[2]++;
  }
  return [...filas.values()].sort((a, b) => b.hechas[2] - a.hechas[2]);
}
