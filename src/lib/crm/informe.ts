export const ZONA = "America/Argentina/Mendoza";

export type DiaInforme = { dia: string; consultas: number; mensajes: number; pedidos: number; pagados: number; cobrado: number };

const diaLocal = (fecha: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(fecha));

/** Resume por día, del más reciente al más viejo. El cobro cuenta en el día en que se creó el pedido. */
export function informeDiario(
  datos: {
    conversaciones: { created_at: string }[];
    mensajes: { created_at: string }[];
    pedidos: { created_at: string; status: string; total: number }[];
  },
  dias: number,
  hoy = new Date(),
): DiaInforme[] {
  const filas = new Map<string, DiaInforme>();
  for (let i = 0; i < dias; i++) {
    const dia = diaLocal(new Date(hoy.getTime() - i * 86_400_000));
    filas.set(dia, { dia, consultas: 0, mensajes: 0, pedidos: 0, pagados: 0, cobrado: 0 });
  }
  for (const c of datos.conversaciones) { const f = filas.get(diaLocal(c.created_at)); if (f) f.consultas += 1; }
  for (const m of datos.mensajes) { const f = filas.get(diaLocal(m.created_at)); if (f) f.mensajes += 1; }
  for (const p of datos.pedidos) {
    const f = filas.get(diaLocal(p.created_at));
    if (!f) continue;
    f.pedidos += 1;
    if (["paid", "shipped", "delivered"].includes(p.status)) { f.pagados += 1; f.cobrado += Number(p.total); }
  }
  return [...filas.values()];
}
