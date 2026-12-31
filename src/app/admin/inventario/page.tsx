import Link from "next/link";
import { crearFicha, guardarMaterial, guardarUbicacion, importarInventario } from "@/app/admin/actions/inventario";
import { CrmForm } from "@/components/crm/CrmForm";
import { Campo, campo, Panel, Vacio } from "@/components/crm/piezas";
import { Badge } from "@/components/ui/Badge";
import { requireAdmin } from "@/lib/auth/session";
import { SUPABASE_ARCHIVOS_BYTES, usoDeposito } from "@/lib/digital/capacidad";
import { ACCESOS, COLECCIONES, DERECHOS, ESTADOS, estados, posiblesDuplicados, publicacion, RESPALDOS, sePuedeVender, tamano, type Derechos, type Estado } from "@/lib/digital/inventario";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Material = {
  id: string; sku: string; title: string; category: string; pack_skus: string[]; source_url: string | null; access_status: string;
  rights_status: Derechos; rights_evidence: string | null; price_ars: number | null; notes: string | null; product_id: string | null;
  collection: keyof typeof COLECCIONES; location: string | null; format: string | null; size_bytes: number | null; sha256: string | null;
  version: string | null; file_date: string | null; provenance: string | null; backup_status: keyof typeof RESPALDOS;
  products: { is_active: boolean; catalog_visible: boolean | null } | null;
};

export default async function InventarioPage({ searchParams }: { searchParams: Promise<{ categoria?: string; derechos?: string; coleccion?: string }> }) {
  await requireAdmin();
  const { categoria, derechos, coleccion } = await searchParams;
  const { data, error } = await (await createClient()).from("digital_inventory")
    .select("id, sku, title, category, pack_skus, source_url, access_status, rights_status, rights_evidence, price_ars, notes, product_id, collection, location, format, size_bytes, sha256, version, file_date, provenance, backup_status, products(is_active, catalog_visible)").order("sku").limit(1000);
  const todos = (data ?? []) as unknown as Material[];
  const categorias = [...new Set(todos.map((m) => m.category))].sort((a, b) => a.localeCompare(b, "es"));
  const lista = todos.filter((m) => (!categoria || m.category === categoria) && (!derechos || m.rights_status === derechos) && (!coleccion || m.collection === coleccion));
  const repetidos = posiblesDuplicados(todos);
  const listos = todos.filter((m) => sePuedeVender(m.rights_status));
  const cuenta = new Map<Estado, number>();
  for (const e of todos.flatMap(estados)) cuenta.set(e, (cuenta.get(e) ?? 0) + 1);
  const lugares = new Map<string, { n: number; bytes: number }>();
  for (const m of todos) {
    const l = lugares.get(m.location ?? "Sin ubicación") ?? { n: 0, bytes: 0 };
    lugares.set(m.location ?? "Sin ubicación", { n: l.n + 1, bytes: l.bytes + Number(m.size_bytes ?? 0) });
  }
  const { data: copia } = await (await createClient()).from("respaldo_registro").select("creado_at, filas, archivos").order("creado_at", { ascending: false }).limit(1).maybeSingle();
  const admin = createAdminClient();
  const depositos = await Promise.all(["entregas", "product-images", "quote-attachments"].map((d) => usoDeposito(admin, d)));
  const usado = depositos.every(Boolean) ? depositos.reduce((t, d) => t + d!.bytes, 0) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Patrimonio digital</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">Archivos, documentos y material de Tienda Pro, siempre privados. Un producto solo se puede vender o entregar cuando su derecho de venta está acreditado.</p>
      </div>
      {error ? <p className="text-sm text-error">No se pudo cargar el inventario.</p> : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(ESTADOS) as Estado[]).map((e) => (
              <div key={e} className="rounded-lg border border-border bg-surface p-3">
                <dt className="text-sm text-muted">{ESTADOS[e]}</dt>
                <dd className="text-2xl font-bold">{cuenta.get(e) ?? 0}</dd>
              </div>
            ))}
          </dl>
          <Panel titulo="Capacidad y ubicación">
            <div className="space-y-3 text-sm">
              <p>
                <strong>Supabase (archivos):</strong>{" "}
                {usado == null ? "no se pudo medir." : `${tamano(usado)} usados de ${tamano(SUPABASE_ARCHIVOS_BYTES)}, quedan ${tamano(SUPABASE_ARCHIVOS_BYTES - usado)}.`}
              </p>
              <p>
                <strong>Última copia externa de la base:</strong>{" "}
                {copia ? `${new Date(copia.creado_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}, ${copia.filas} filas.` : "todavía no hay ninguna."}
              </p>
              <p>
                <strong>Google Drive:</strong> la tienda no tiene acceso para medirlo.{" "}
                <a href="https://drive.google.com/settings/storage" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">Ver el espacio en Drive</a>
              </p>
              <ul className="divide-y divide-border">
                {[...lugares].sort((a, b) => b[1].n - a[1].n).map(([lugar, l]) => (
                  <li key={lugar} className="flex justify-between gap-3 py-2">
                    <span className="break-words">{lugar}</span>
                    <span className="shrink-0 text-muted">{l.n}{l.bytes > 0 && `, ${tamano(l.bytes)} medidos`}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
          <p className="text-sm"><strong>{listos.filter((m) => m.price_ars).length}</strong> materiales con derechos y precio.</p>
          <form className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-medium">Colección
              <select name="coleccion" defaultValue={coleccion ?? ""} className={`mt-1 ${campo}`}><option value="">Todas</option>{Object.entries(COLECCIONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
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
                      <Badge tone={sePuedeVender(m.rights_status) ? "available" : m.rights_status === "rechazado" ? "soldout" : "neutral"}>{DERECHOS[m.rights_status]}</Badge>{" "}
                      {repetidos.has(m.sku) && <Badge tone="neutral">Posible duplicado</Badge>}
                      <span className="mt-1 block text-sm text-muted">{m.category}. {m.price_ars ? Number(m.price_ars).toLocaleString("es-AR", { style: "currency", currency: "ARS" }) : "Sin precio"}. {m.sku}</span>
                      <span className="block text-sm text-muted">{estados(m).map((e) => ESTADOS[e]).join(", ")}. {publicacion(m.products)}.</span>
                      <span className="block text-sm text-muted">{COLECCIONES[m.collection]}. {RESPALDOS[m.backup_status]}. {[m.format, tamano(m.size_bytes), m.file_date].filter(Boolean).join(", ")}</span>
                    </summary>
                    <div className="mt-4 space-y-4 border-t border-border pt-4">
                      <p className="text-sm text-muted">
                        Acceso: {ACCESOS[m.access_status] ?? m.access_status}.{m.pack_skus.length > 0 && ` Packs: ${m.pack_skus.join(", ")}.`} {m.notes}{" "}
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
                      {m.sha256 && <p className="break-all font-mono text-xs text-muted">SHA-256 {m.sha256}</p>}
                      <CrmForm accion={guardarUbicacion} boton="Guardar ubicación" secundario>
                        <input type="hidden" name="id" value={m.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block text-sm font-medium">Colección
                            <select name="collection" defaultValue={m.collection} className={`mt-1 ${campo}`}>{Object.entries(COLECCIONES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                          </label>
                          <label className="block text-sm font-medium">Respaldo
                            <select name="backup_status" defaultValue={m.backup_status} className={`mt-1 ${campo}`}>{Object.entries(RESPALDOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                          </label>
                          <Campo label="Dónde está" name="location" defaultValue={m.location ?? ""} maxLength={500} />
                          <Campo label="Procedencia" name="provenance" defaultValue={m.provenance ?? ""} maxLength={500} />
                          <Campo label="Versión" name="version" defaultValue={m.version ?? ""} maxLength={40} />
                        </div>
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
