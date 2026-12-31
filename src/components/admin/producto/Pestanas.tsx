import Link from "next/link";
import {
  cambiarEstado, duplicarProducto, guardarDerechos, guardarFisico, guardarGeneral, guardarPrecios, guardarVenta, pedirPropuesta,
  quitarArchivo, quitarImagen, vincularDrive, vincularExistente,
} from "@/app/admin/actions/ficha";
import { Subida } from "@/components/admin/producto/Subida";
import { CrmForm } from "@/components/crm/CrmForm";
import { Campo, campo, Panel, Vacio } from "@/components/crm/piezas";
import { Badge } from "@/components/ui/Badge";
import { DERECHOS } from "@/lib/digital/inventario";
import { COMERCIO, ESTADOS, MEDIOS, TIPOS, aCampoFecha, opcion, pesoLegible, precioVigente, type Opcion } from "@/lib/productos/ficha";
import { credencialDrive } from "@/lib/digital/drive";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/utils";
import type { Product } from "@/types/database";

const area = `mt-1 h-auto py-2 ${campo}`;

function Texto({ label, name, value, rows = 3 }: { label: string; name: string; value?: string | null; rows?: number }) {
  return (
    <label className="block text-sm font-medium">{label}
      <textarea name={name} rows={rows} defaultValue={value ?? ""} className={area} />
    </label>
  );
}

function Casilla({ label, name, checked }: { label: string; name: string; checked: boolean }) {
  return (
    <label className="flex min-h-9 items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} className="h-4 w-4" /> {label}
    </label>
  );
}

const atributo = (p: Product, k: string) => String(p.attributes?.[k] ?? "");
const Id = ({ p }: { p: Product }) => <input type="hidden" name="id" value={p.id} />;

export function Estados({ p }: { p: Product }) {
  const acciones: [string, string, boolean][] = [
    ["publicar", "Publicar", p.status !== "publicado" && p.status !== "archivado"],
    ["pausar", "Despublicar", p.status === "publicado"],
    ["revision", "Enviar a revisión", p.status === "borrador"],
    ["autorizar", "Autorizar", p.status === "revision"],
    ["archivar", "Archivar", p.status !== "archivado"],
    ["restaurar", "Recuperar", p.status === "archivado"],
  ];
  return (
    <div className="flex flex-wrap items-start gap-2">
      {acciones.filter((a) => a[2]).map(([accion, texto]) => (
        <CrmForm key={accion} accion={cambiarEstado} boton={texto} secundario={accion !== "publicar"} className="max-w-xs">
          <Id p={p} />
          <input type="hidden" name="accion" value={accion} />
        </CrmForm>
      ))}
      <form action={duplicarProducto}>
        <Id p={p} />
        <button className="h-9 rounded-lg border border-border px-3.5 text-xs font-semibold hover:border-brand">Duplicar</button>
      </form>
      <Link href={`/admin/productos/${p.id}/vista`} className="inline-flex h-9 items-center rounded-lg border border-border px-3.5 text-xs font-semibold hover:border-brand">
        Previsualizar
      </Link>
      <Badge tone={p.status === "publicado" ? "available" : p.status === "archivado" ? "inactive" : "neutral"} className="h-9">{ESTADOS[p.status]}</Badge>
    </div>
  );
}

export function General({ p, categorias }: { p: Product; categorias: { id: string; name: string }[] }) {
  return (
    <Panel titulo="Información general">
      <CrmForm accion={guardarGeneral} boton="Guardar">
        <Id p={p} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Nombre comercial" name="name" defaultValue={p.name} required />
          <Campo label="SKU (vacío: automático)" name="sku" defaultValue={p.sku ?? ""} />
          <label className="block text-sm font-medium">Tipo de producto
            <select name="product_type" defaultValue={p.product_type} className={`mt-1 ${campo}`}>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Categoría
            <select name="category_id" defaultValue={p.category_id ?? ""} className={`mt-1 ${campo}`}>
              <option value="">Sin categoría</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <Campo label="Subcategoría" name="subcategory" defaultValue={p.subcategory ?? ""} />
          <Campo label="Marca" name="brand" defaultValue={p.brand ?? ""} />
        </div>
        <Campo label="Etiquetas, separadas por comas" name="tags" defaultValue={(p.tags ?? []).join(", ")} />
        <Campo label="Descripción breve" name="short_description" defaultValue={p.short_description ?? ""} maxLength={300} />
        <Texto label="Descripción completa" name="description" value={p.description} rows={6} />
        {p.product_type === "pack" && (
          <>
            <Texto label="Qué incluye el pack, un renglón por producto" name="pack_items" value={atributo(p, "pack_items")} />
            <Casilla label="Incluye archivos para descargar" name="includes_files" checked={p.attributes?.includes_files !== false} />
          </>
        )}
      </CrmForm>
    </Panel>
  );
}

export function Precios({ p }: { p: Product }) {
  const vigente = precioVigente(p);
  const costo = p.cost_price == null ? null : Number(p.cost_price);
  return (
    <div className="space-y-4">
      <Panel titulo="Precios y promoción">
        <p className="mb-3 text-sm text-muted">
          Hoy se cobra <strong className="text-foreground">{formatPrice(vigente)}</strong>.
          {costo != null && vigente > 0 && ` Ganancia ${formatPrice(vigente - costo)} (margen ${Math.round(((vigente - costo) / vigente) * 100)} %${costo > 0 ? `, rentabilidad sobre costo ${Math.round(((vigente - costo) / costo) * 100)} %` : ""}).`}
          {" "}Moneda: pesos argentinos.
        </p>
        <CrmForm accion={guardarPrecios} boton="Guardar precios">
          <Id p={p} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Campo label="Precio de venta" name="price" type="number" min="0" step="0.01" defaultValue={p.price} required />
            <Campo label="Costo" name="cost_price" type="number" min="0" step="0.01" defaultValue={p.cost_price ?? ""} />
            <Campo label="Precio anterior (tachado)" name="compare_at_price" type="number" min="0" step="0.01" defaultValue={p.compare_at_price ?? ""} />
            <Campo label="Precio promocional" name="promo_price" type="number" min="0" step="0.01" defaultValue={p.promo_price ?? ""} />
            <Campo label="Promoción desde" name="promo_starts_at" type="datetime-local" defaultValue={aCampoFecha(p.promo_starts_at)} />
            <Campo label="Promoción hasta" name="promo_ends_at" type="datetime-local" defaultValue={aCampoFecha(p.promo_ends_at)} />
            <Campo label="Impuestos incluidos (%)" name="tax_rate" type="number" min="0" step="0.01" defaultValue={atributo(p, "tax_rate")} />
          </div>
          <p className="text-xs text-muted">Las fechas son de Argentina. La promoción se activa y se apaga sola.</p>
        </CrmForm>
      </Panel>
      <Panel titulo="Banner y propuesta del equipo">
        <p className="mb-3 text-sm">
          <Link href={`/admin/promociones?producto=${p.id}`} className="font-semibold text-brand hover:underline">Crear o ver banners de este producto</Link>
        </p>
        <CrmForm accion={pedirPropuesta} boton="Pedir propuesta" secundario>
          <Id p={p} />
          <Campo label="Qué querés que preparen" name="pedido" maxLength={500} />
        </CrmForm>
      </Panel>
    </div>
  );
}

export async function Archivos({ p }: { p: Product }) {
  const admin = createAdminClient();
  const [propios, otros, inventario] = await Promise.all([
    admin.from("digital_delivery_resources")
      .select("id, provider, label, external_resource_id, size_bytes, mime_type, version, active")
      .eq("product_id", p.id).is("removed_at", null).order("created_at"),
    admin.from("digital_delivery_resources").select("id, label, external_resource_id, size_bytes, products(name)")
      .neq("product_id", p.id).is("removed_at", null).order("created_at", { ascending: false }).limit(200),
    (await createClient()).from("digital_inventory").select("rights_status, rights_evidence").eq("product_id", p.id).maybeSingle(),
  ]);
  const lista = propios.data ?? [];
  const usados = new Set(lista.map((r) => r.external_resource_id));
  const disponibles = (otros.data ?? []).filter((r) => !usados.has(r.external_resource_id));
  const derechos = inventario.data?.rights_status ?? "pendiente";
  const drive = credencialDrive();

  return (
    <div className="space-y-4">
      <Panel titulo="Derecho de venta">
        <CrmForm accion={guardarDerechos} boton="Guardar derechos">
          <Id p={p} />
          <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
            <label className="block text-sm font-medium">Estado
              <select key={derechos} name="rights_status" defaultValue={derechos} className={`mt-1 ${campo}`}>
                {Object.entries(DERECHOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <Campo label="Licencia, factura o por qué es propio" name="rights_evidence" defaultValue={inventario.data?.rights_evidence ?? ""} maxLength={2000} />
          </div>
          <p className="text-xs text-muted">Sin derecho acreditado, los archivos se guardan igual pero no se entregan ni se pueden vender.</p>
        </CrmForm>
      </Panel>

      <Panel titulo={`Archivos que recibe el comprador (${lista.length})`}>
        {!lista.length && <Vacio>Todavía no hay archivos.</Vacio>}
        <ul className="mb-4 text-sm">
          {lista.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-3">
              <span className="min-w-0">
                <span className="block break-words font-medium">{r.label}</span>
                <span className="text-xs text-muted">
                  {r.provider === "google_drive" ? "Google Drive" : "Depósito privado"}. {pesoLegible(r.size_bytes)} {r.mime_type ?? ""} {!r.active
                    ? "Guardado, sin entrega"
                    : r.provider === "google_drive" && !r.external_resource_id.startsWith("file:")
                      ? "Carpeta compartida: no es descarga protegida"
                      : r.provider === "google_drive" && !drive ? "Falta conectar Drive para entregarlo" : "Listo para entregar"}
                </span>
              </span>
              <a href={`/admin/productos/${p.id}/probar?archivo=${r.id}`} target="_blank" rel="noopener" className="ml-auto h-9 rounded-lg border border-border px-3 py-1.5 font-semibold hover:border-brand">Probar descarga</a>
              <form action={quitarArchivo}>
                <Id p={p} />
                <input type="hidden" name="resource_id" value={r.id} />
                <button className="h-9 rounded-lg border border-border px-3 font-semibold hover:border-error hover:text-error">Quitar</button>
              </form>
            </li>
          ))}
        </ul>
        <Subida productId={p.id} destino="archivo" label="Subir desde la computadora (hasta 50 MB cada uno)" />
        <p className="text-xs text-muted">Si pesa más de 50 MB, subilo a Google Drive (retoma solo si se corta) y pegá el enlace abajo. Subir otra vez un archivo con el mismo nombre crea una versión nueva; la anterior queda guardada.</p>
      </Panel>

      <Panel titulo="Usar algo que ya está guardado">
        {disponibles.length > 0 && (
          <CrmForm accion={vincularExistente} boton="Agregar sin duplicar" secundario className="mb-5">
            <Id p={p} />
            <label className="block text-sm font-medium">Archivo de otro producto
              <select name="resource_id" className={`mt-1 ${campo}`}>
                {disponibles.map((r) => (
                  <option key={r.id} value={r.id}>{r.label} ({(r.products as unknown as { name: string } | null)?.name})</option>
                ))}
              </select>
            </label>
          </CrmForm>
        )}
        <CrmForm accion={vincularDrive} boton="Vincular Drive" secundario>
          <Id p={p} />
          <label className="block text-sm font-medium">Enlaces de Google Drive, uno por línea
            <textarea name="drive" rows={3} maxLength={5000} placeholder="https://drive.google.com/…" className={`mt-1 ${campo}`} />
          </label>
          <Campo label="Nombre que ve el comprador (si es un solo archivo)" name="label" maxLength={100} />
          <p className="text-xs text-muted">
            {drive
              ? `Antes, compartí el archivo o la carpeta como lector con ${drive.client_email}. No se copia ni se hace público: el comprador descarga desde la tienda con un enlace que vence.`
              : "Drive todavía no está conectado: el enlace se guarda, pero no se entrega ni se puede publicar hasta conectarlo."}
          </p>
        </CrmForm>
      </Panel>
    </div>
  );
}

export async function Imagenes({ p }: { p: Product }) {
  const { data } = await (await createClient()).from("product_media").select("id, kind, url").eq("product_id", p.id).order("position");
  return (
    <div className="space-y-4">
      <Panel titulo="Portada">
        {p.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.image_url} alt="" className="mb-3 h-40 w-40 rounded-xl object-cover" />
        ) : <Vacio>Falta la portada.</Vacio>}
        <Subida productId={p.id} destino="portada" label={p.image_url ? "Cambiar portada" : "Subir portada"} accept="image/*" varios={false} />
      </Panel>
      {Object.entries(MEDIOS).map(([k, titulo]) => (
        <Panel key={k} titulo={titulo}>
          <ul className="mb-3 flex flex-wrap gap-3">
            {(data ?? []).filter((m) => m.kind === k).map((m) => (
              <li key={m.id} className="text-center">
                <a href={m.url} target="_blank" rel="noopener noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-border bg-surface-muted">
                  {m.url.endsWith(".pdf") ? <span className="flex h-full items-center justify-center text-xs font-semibold">PDF</span>
                    // eslint-disable-next-line @next/next/no-img-element
                    : <img src={m.url} alt="" className="h-full w-full object-cover" />}
                </a>
                <form action={quitarImagen}>
                  <Id p={p} />
                  <input type="hidden" name="media_id" value={m.id} />
                  <button className="mt-1 text-xs font-semibold text-muted hover:text-error">Quitar</button>
                </form>
              </li>
            ))}
          </ul>
          <Subida productId={p.id} destino={k as keyof typeof MEDIOS} label="Agregar" accept={k === "muestra" ? "image/*,application/pdf" : "image/*"} />
          {k === "muestra" && <p className="text-xs text-muted">La muestra es pública: subí solo lo que regalás.</p>}
        </Panel>
      ))}
    </div>
  );
}

export function Fisico({ p }: { p: Product }) {
  return (
    <Panel titulo="Producto físico">
      <p className="mb-3 text-sm text-muted">Stock actual: {p.stock}. Las entradas y salidas se cargan abajo.</p>
      <CrmForm accion={guardarFisico} boton="Guardar">
        <Id p={p} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Variantes" name="variants" defaultValue={atributo(p, "variants")} />
          <Campo label="Colores" name="colors" defaultValue={atributo(p, "colors")} />
          <Campo label="Medidas" name="sizes" defaultValue={atributo(p, "sizes")} />
          <Campo label="Materiales" name="materials" defaultValue={atributo(p, "materials")} />
          <Campo label="Peso (gramos)" name="weight_g" defaultValue={atributo(p, "weight_g")} />
          <Campo label="Dimensiones del paquete" name="dimensions" defaultValue={atributo(p, "dimensions")} />
          <Campo label="Stock mínimo" name="low_stock_threshold" type="number" min="0" defaultValue={p.low_stock_threshold} />
          <Campo label="Condiciones de envío" name="shipping_notes" defaultValue={atributo(p, "shipping_notes")} />
        </div>
        <div className="flex flex-wrap gap-x-5">
          <Casilla label="Controlar stock" name="track_stock" checked={p.track_stock} />
          <Casilla label="Se fabrica bajo pedido" name="made_to_order" checked={p.attributes?.made_to_order === true} />
          <Casilla label="Retiro" name="pickup" checked={p.attributes?.pickup === true} />
          <Casilla label="Envío" name="shipping" checked={p.attributes?.shipping === true} />
        </div>
      </CrmForm>
    </Panel>
  );
}

export function Venta({ p }: { p: Product }) {
  return (
    <Panel titulo="Cómo se muestra y se vende">
      <CrmForm accion={guardarVenta} boton="Guardar">
        <Id p={p} />
        <div className="grid gap-x-5 sm:grid-cols-2">
          {(Object.keys(COMERCIO) as Opcion[]).map((k) => <Casilla key={k} name={k} label={COMERCIO[k][0]} checked={opcion(p.commerce, k)} />)}
          <Casilla name="is_featured" label="Mostrar como destacado" checked={p.is_featured} />
        </div>
        <p className="text-xs text-muted">Para sacarlo un tiempo usá «Despublicar». El cobro sigue limitado a las cuentas de prueba habilitadas.</p>
      </CrmForm>
    </Panel>
  );
}
