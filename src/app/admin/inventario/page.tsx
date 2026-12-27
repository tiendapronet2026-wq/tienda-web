import Link from "next/link";
import { crearFicha, guardarMaterial, importarInventario } from "@/app/admin/actions/inventario";
import { CrmForm } from "@/components/crm/CrmForm";
import { Campo, campo, Panel, Vacio } from "@/components/crm/piezas";
import { Badge } from "@/components/ui/Badge";
import { requireAdmin } from "@/lib/auth/session";
import { DERECHOS, sePuedeVender, type Derechos } from "@/lib/digital/inventario";
import { createClient } from "@/lib/supabase/server";

type Material = {
  id: string; sku: string; title: string; category: string; pack_skus: string[]; source_url: string | null; access_status: string;
  rights_status: Derechos; rights_evidence: string | null; price_ars: number | null; notes: string | null; product_id: string | null;
};

export default async function InventarioPage({ searchParams }: { searchParams: Promise<{ categoria?: string; derechos?: string }> }) {
  await requireAdmin();
  const { categoria, derechos } = await searchParams;
  const { data, error } = await (await createClient()).from("digital_inventory")
    .select("id, sku, title, category, pack_skus, source_url, access_status, rights_status, rights_evidence, price_ars, notes, product_id").order("sku").limit(1000);
  const todos = (data ?? []) as Material[];
  const categorias = [...new Set(todos.map((m) => m.category))].sort((a, b) => a.localeCompare(b, "es"));
  const lista = todos.filter((m) => (!categoria || m.category === categoria) && (!derechos || m.rights_status === derechos));
  const listos = todos.filter((m) => sePuedeVender(m.rights_status));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Inventario digital</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">Material disponible, todavía privado. Un producto solo se puede vender o entregar cuando su derecho de venta está acreditado.</p>
      </div>
      {error ? <p className="text-sm text-error">No se pudo cargar el inventario.</p> : (
        <>
          <p className="text-sm">
            <strong>{todos.length}</strong> materiales, <strong>{listos.length}</strong> con derechos y <strong>{listos.filter((m) => m.price_ars).length}</strong> con precio.
          </p>
          <form className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">Categoría
              <select name="categoria" defaultValue={categoria ?? ""} className={`mt-1 ${campo}`}><option value="">Todas</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label className="text-sm font-medium">Derechos
              <select name="derechos" defaultValue={derechos ?? ""} className={`mt-1 ${campo}`}><option value="">Todos</option>{Object.entries(DERECHOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <button className="h-11 rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:border-brand">Filtrar</button>
          </form>
          {!lista.length ? <Vacio>{todos.length ? "Nada coincide con el filtro." : "El inventario está vacío. Importá la planilla de auditoría más abajo."}</Vacio> : (
            <ul className="divide-y divide-border rounded-[var(--radius-xl)] border border-border bg-surface">
              {lista.map((m) => (
                <li key={m.id}>
                  <details className="p-4">
                    <summary className="cursor-pointer">
                      <span className="font-medium break-words">{m.title || m.sku}</span>{" "}
                      <Badge tone={sePuedeVender(m.rights_status) ? "available" : m.rights_status === "rechazado" ? "soldout" : "neutral"}>{DERECHOS[m.rights_status]}</Badge>
                      <span className="mt-1 block text-sm text-muted">{m.category}. {m.price_ars ? Number(m.price_ars).toLocaleString("es-AR", { style: "currency", currency: "ARS" }) : "Sin precio"}. {m.sku}</span>
                    </summary>
                    <div className="mt-4 space-y-4 border-t border-border pt-4">
                      <p className="text-sm text-muted">
                        Acceso: {m.access_status}.{m.pack_skus.length > 0 && ` Packs: ${m.pack_skus.join(", ")}.`} {m.notes}{" "}
                        {m.source_url && <a href={m.source_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">Abrir origen</a>}
                      </p>
                      <CrmForm accion={guardarMaterial} boton="Guardar">
                        <input type="hidden" name="id" value={m.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block text-sm font-medium">Derechos
                            <select name="rights_status" defaultValue={m.rights_status} className={`mt-1 ${campo}`}>{Object.entries(DERECHOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                          </label>
                          <Campo label="Precio en pesos" name="price_ars" type="number" min="1" step="0.01" defaultValue={m.price_ars ?? ""} />
                        </div>
                        <Campo label="Evidencia: licencia, factura o autoría" name="rights_evidence" defaultValue={m.rights_evidence ?? ""} maxLength={2000} />
                      </CrmForm>
                      {m.product_id ? <Link href={`/admin/productos/${m.product_id}`} className="text-sm font-semibold text-brand hover:underline">Ver la ficha del producto</Link>
                        : sePuedeVender(m.rights_status) && m.price_ars ? <CrmForm accion={crearFicha} boton="Crear ficha pausada" secundario><input type="hidden" name="id" value={m.id} /></CrmForm> : null}
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <Panel titulo="Importar desde la planilla">
            <CrmForm accion={importarInventario} boton="Importar">
              <label className="block text-sm font-medium">Pegá la hoja completa, con su encabezado
                <textarea name="planilla" rows={5} required className={`mt-1 h-auto py-2 font-mono ${campo}`} />
              </label>
              <p className="text-sm text-muted">Sirven IMP_Productos, IMP_Recursos e IMP_Pack_Items. No duplica filas y nunca importa la licencia como acreditada.</p>
            </CrmForm>
          </Panel>
        </>
      )}
    </div>
  );
}
