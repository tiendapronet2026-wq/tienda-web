import { guardarBanner } from "@/app/admin/actions/promociones";
import { Subida } from "@/components/admin/producto/Subida";
import { CrmForm } from "@/components/crm/CrmForm";
import { Campo, campo, Panel, Vacio } from "@/components/crm/piezas";
import { BannerVista } from "@/components/store/Banners";
import { Badge } from "@/components/ui/Badge";
import { requireAdmin } from "@/lib/auth/session";
import { aCampoFecha } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";

type Fila = {
  id: string; product_id: string | null; title: string; subtitle: string | null; image_url: string | null; link: string | null;
  placement: string; template: string; starts_at: string | null; ends_at: string | null; active: boolean; clicks: number;
};
const LUGARES = { inicio: "Inicio", catalogo: "Catálogo", producto: "Ficha de producto" };
const PLANTILLAS = { marca: "Institucional", oferta: "Oferta", oscura: "Oscura" };

function Formulario({ b, productos, producto }: { b?: Fila; productos: { id: string; name: string }[]; producto?: string }) {
  const select = (name: string, label: string, valor: string, opciones: [string, string][]) => (
    <label className="block text-sm font-medium">{label}
      <select name={name} defaultValue={valor} className={`mt-1 ${campo}`}>{opciones.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    </label>
  );
  return (
    <CrmForm accion={guardarBanner} boton={b ? "Guardar" : "Crear banner"}>
      {b && <input type="hidden" name="id" value={b.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo label="Título" name="title" required maxLength={120} defaultValue={b?.title ?? ""} />
        <Campo label="Texto secundario" name="subtitle" maxLength={200} defaultValue={b?.subtitle ?? ""} />
        {select("product_id", "Producto", b?.product_id ?? producto ?? "", [["", "Ninguno"], ...productos.map((p) => [p.id, p.name] as [string, string])])}
        <Campo label="Destino (vacío: el producto)" name="link" defaultValue={b?.link ?? ""} />
        {select("placement", "Ubicación", b?.placement ?? "inicio", Object.entries(LUGARES))}
        {select("template", "Plantilla", b?.template ?? "marca", Object.entries(PLANTILLAS))}
        <Campo label="Se muestra desde" name="starts_at" type="datetime-local" defaultValue={aCampoFecha(b?.starts_at)} />
        <Campo label="Hasta" name="ends_at" type="datetime-local" defaultValue={aCampoFecha(b?.ends_at)} />
      </div>
      <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={b?.active} className="h-4 w-4" /> Activo</label>
    </CrmForm>
  );
}

export default async function PromocionesPage({ searchParams }: { searchParams: Promise<{ producto?: string }> }) {
  await requireAdmin();
  const { producto } = await searchParams;
  const db = await createClient();
  const [banners, productos] = await Promise.all([
    db.from("store_banners").select("*").order("created_at", { ascending: false }),
    db.from("products").select("id, name").neq("status", "archivado").order("name"),
  ]);
  const lista = ((banners.data ?? []) as Fila[]).filter((b) => !producto || b.product_id === producto);

  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Promociones y banners</h1>
        <p className="mt-1 text-sm text-muted">Promociones dentro de la tienda. No son publicidad paga. El precio promocional se carga en cada producto.</p>
      </div>
      {banners.error ? <p className="text-sm text-error">No se pudieron cargar los banners.</p> : !lista.length && <Vacio>Todavía no hay banners.</Vacio>}
      {lista.map((b) => (
        <Panel key={b.id} titulo={b.title}>
          <BannerVista b={b} />
          <p className="my-3 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge tone={b.active ? "available" : "inactive"}>{b.active ? "Activo" : "Apagado"}</Badge>
            {LUGARES[b.placement as keyof typeof LUGARES]}. {b.clicks} clics.
          </p>
          <Subida productId={b.id} destino="banner" label="Diseño propio" accept="image/*" varios={false} />
          <details>
            <summary className="cursor-pointer py-2 text-sm font-semibold text-brand">Editar</summary>
            <Formulario b={b} productos={productos.data ?? []} />
          </details>
        </Panel>
      ))}
      <Panel titulo="Nuevo banner">
        <Formulario productos={productos.data ?? []} producto={producto} />
      </Panel>
    </div>
  );
}
