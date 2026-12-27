import Link from "next/link";
import { cambiarRecurso } from "@/app/admin/actions/crm";
import { Panel, Vacio } from "@/components/crm/piezas";
import { Badge } from "@/components/ui/Badge";
import { requireAdmin } from "@/lib/auth/session";
import { fechaHora } from "@/lib/crm/reglas";
import { createAdminClient } from "@/lib/supabase/admin";

type Recurso = { id: string; label: string; active: boolean; external_resource_id: string; updated_at: string };
type Producto = { id: string; name: string; is_active: boolean; digital_delivery_resources: Recurso[] };

export default async function ArchivosPage() {
  await requireAdmin();
  const { data, error } = await createAdminClient()
    .from("products")
    .select("id, name, is_active, digital_delivery_resources(id, label, active, external_resource_id, updated_at)")
    .eq("fulfillment_type", "digital")
    .order("name");
  const productos = (data ?? []) as unknown as Producto[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Archivos y entregas</h1>
        <p className="mt-2 text-sm text-muted">Lo que recibe cada comprador. Los enlaces solo se ven acá y después de un pago acreditado.</p>
      </div>
      {error ? (
        <p className="text-sm text-error">No se pudieron cargar los archivos.</p>
      ) : !productos.length ? (
        <Vacio>Todavía no hay productos digitales.</Vacio>
      ) : (
        productos.map((p) => {
          const listo = p.digital_delivery_resources.some((r) => r.active);
          return (
            <Panel key={p.id} titulo={p.name}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge tone={p.is_active ? "active" : "inactive"}>{p.is_active ? "A la venta" : "Pausado"}</Badge>
                <Badge tone={listo ? "available" : "soldout"}>{listo ? "Entrega lista" : "Falta el archivo"}</Badge>
                <Link href={`/admin/productos/${p.id}`} className="ml-auto text-sm font-semibold text-brand hover:underline">
                  {listo ? "Editar" : "Cargar archivo"}
                </Link>
              </div>
              <ul className="text-sm">
                {p.digital_delivery_resources.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 border-t border-border py-3">
                    <span className="min-w-0">
                      <span className="block font-medium">{r.label}</span>
                      <span className="block truncate font-mono text-xs text-muted">{r.external_resource_id}</span>
                      <span className="text-xs text-muted">Actualizado el {fechaHora(r.updated_at)}</span>
                    </span>
                    <form action={cambiarRecurso}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="active" value={r.active ? "0" : "1"} />
                      <button className="h-9 rounded-lg border border-border px-3 font-semibold hover:border-brand">{r.active ? "Pausar" : "Activar"}</button>
                    </form>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })
      )}
    </div>
  );
}
