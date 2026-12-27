import { Panel } from "@/components/crm/piezas";
import { requireAdmin } from "@/lib/auth/session";
import { informeDiario } from "@/lib/crm/informe";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/utils";

const DIAS = 14;

export default async function InformesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString();
  const [conversaciones, mensajes, pedidos] = await Promise.all([
    supabase.from("sales_conversations").select("created_at").gte("created_at", desde).limit(1000),
    supabase.from("sales_messages").select("created_at").eq("direction", "inbound").gte("created_at", desde).limit(1000),
    supabase.from("orders").select("created_at, status, total, notes").gte("created_at", desde).limit(1000),
  ]);
  const error = conversaciones.error || mensajes.error || pedidos.error;
  const filas = informeDiario(
    {
      conversaciones: conversaciones.data ?? [],
      mensajes: mensajes.data ?? [],
      // Las pruebas internas no son ventas.
      pedidos: (pedidos.data ?? []).filter((p) => !/^\[(DIGITAL_|GATE|SMOKE|TEST)/i.test(p.notes ?? "")),
    },
    DIAS,
  );
  const columnas = ["Día", "Consultas nuevas", "Mensajes recibidos", "Pedidos", "Pagados", "Cobrado"];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Informes</h1>
        <p className="mt-2 text-sm text-muted">Actividad comercial por día, últimos {DIAS} días.</p>
      </div>
      {error ? (
        <p className="text-sm text-error">No se pudo cargar el informe.</p>
      ) : (
        <Panel titulo="Reporte diario">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  {columnas.map((c) => <th key={c} scope="col" className="whitespace-nowrap py-2 pr-4 font-medium">{c}</th>)}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {filas.map((f) => (
                  <tr key={f.dia} className="border-t border-border">
                    <th scope="row" className="py-2 pr-4 text-left font-medium">{f.dia.split("-").reverse().join("/")}</th>
                    <td className="pr-4">{f.consultas}</td>
                    <td className="pr-4">{f.mensajes}</td>
                    <td className="pr-4">{f.pedidos}</td>
                    <td className="pr-4">{f.pagados}</td>
                    <td>{formatPrice(f.cobrado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
