import Link from "next/link";
import { importarProductos } from "@/app/admin/actions/ficha";
import { CrmForm } from "@/components/crm/CrmForm";
import { campo, Panel, Vacio } from "@/components/crm/piezas";
import { ProductImage } from "@/components/ProductImage";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { requireAdmin } from "@/lib/auth/session";
import { ESTADOS, TIPOS, precioVigente } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/utils";
import type { Product } from "@/types/database";

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoria?: string; estado?: string; tipo?: string }>;
}) {
  await requireAdmin();
  const { q, categoria, estado, tipo } = await searchParams;
  const supabase = await createClient();
  const { data: categories } = await supabase.from("categories").select("id, name").order("name");

  let query = supabase.from("products").select("*, categories(name)").order("created_at", { ascending: false }).limit(500);
  const buscado = q?.replace(/[,()"\\%]/g, " ").trim();
  if (buscado) query = query.or(`name.ilike.%${buscado}%,sku.ilike.%${buscado}%`);
  if (categoria) query = query.eq("category_id", categoria);
  if (tipo) query = query.eq("product_type", tipo);
  query = estado ? query.eq("status", estado) : query.neq("status", "archivado");
  const { data } = await query;
  const products = (data ?? []) as Product[];
  const select = `${campo} sm:w-auto`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Productos</h1>
        <div className="flex gap-2">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- es una descarga, no una página */}
          <a href="/admin/productos/exportar" className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:border-brand">Exportar</a>
          <ButtonLink href="/admin/productos/nuevo">Nuevo producto</ButtonLink>
        </div>
      </div>

      <form className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <input name="q" defaultValue={q} placeholder="Nombre o SKU" aria-label="Buscar" className={`${campo} sm:w-56`} />
        <select name="categoria" defaultValue={categoria ?? ""} aria-label="Categoría" className={select}>
          <option value="">Todas las categorías</option>
          {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="tipo" defaultValue={tipo ?? ""} aria-label="Tipo" className={select}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select name="estado" defaultValue={estado ?? ""} aria-label="Estado" className={select}>
          <option value="">Sin archivados</option>
          {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="h-11 rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:border-brand">Filtrar</button>
      </form>

      {!products.length ? <Vacio>No hay productos que coincidan.</Vacio> : (
        <ul className="divide-y divide-border rounded-[var(--radius-xl)] border border-border bg-surface">
          {products.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/productos/${p.id}`} className="flex items-center gap-3 p-3 hover:bg-surface-muted">
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                  <ProductImage src={p.image_url} alt="" className="object-cover" sizes="48px" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {TIPOS[p.product_type]}. {p.categories?.name ?? "Sin categoría"}. {p.sku ?? "Sin SKU"}{p.track_stock ? `. Stock ${p.stock}` : ""}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-sm font-semibold">{formatPrice(precioVigente(p))}</span>
                  <Badge tone={p.status === "publicado" ? "available" : "neutral"}>{ESTADOS[p.status]}</Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details className="rounded-[var(--radius-xl)]">
        <summary className="cursor-pointer py-2 text-sm font-semibold text-brand">Importar varios productos</summary>
        <Panel titulo="Pegar una planilla">
          <CrmForm accion={importarProductos} boton="Importar como borradores">
            <textarea name="planilla" rows={5} required aria-label="Planilla" className={`h-auto py-2 font-mono ${campo}`} placeholder="nombre;tipo;precio;categoria;descripcion_breve" />
            <p className="text-sm text-muted">Usá las mismas columnas que da «Exportar». Nunca publica ni pisa productos existentes.</p>
          </CrmForm>
        </Panel>
      </details>
    </div>
  );
}
