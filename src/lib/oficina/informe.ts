export type FilaInforme = { role: string; hechas: [number, number, number]; pendientes: number };

export type TrabajoBreve = { role: string; status: string; finished_at: string | null };

const DIA = 86_400_000;

/** Tareas resueltas hoy, en 7 y en 30 días por profesional, y lo que sigue esperando. Sin trabajo no hay fila. */
export function informe(trabajo: TrabajoBreve[], ahora: Date): FilaInforme[] {
  const dia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  const filas = new Map<string, FilaInforme>();
  for (const t of trabajo) {
    const fila = filas.get(t.role) ?? { role: t.role, hechas: [0, 0, 0], pendientes: 0 };
    filas.set(t.role, fila);
    if (t.status !== "hecho") fila.pendientes++;
    if (t.status !== "hecho" || !t.finished_at) continue;
    const fin = new Date(t.finished_at);
    const antiguedad = ahora.getTime() - fin.getTime();
    if (dia(fin) === dia(ahora)) fila.hechas[0]++;
    if (antiguedad <= 7 * DIA) fila.hechas[1]++;
    if (antiguedad <= 30 * DIA) fila.hechas[2]++;
  }
  return [...filas.values()].sort((a, b) => b.hechas[2] - a.hechas[2]);
}
