import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { createClient } from "@/lib/supabase/server";
import { PILOT_DIGITAL_1000_SKU } from "@/lib/digital/constants";
import { Banners } from "@/components/store/Banners";
import { campo } from "@/components/crm/piezas";
import { TIPOS, opcion, precioVigente } from "@/lib/productos/ficha";
import type { Product } from "@/types/database";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string; q?: string; ver?: string; tipo?: string }>;
}) {
  const { categoria, q, ver, tipo } = await searchParams;
  const supabase = await createClient();

  const { data: categories } = await supabase
    .from("categories")
    .select("*")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");

  let query = supabase
    .from("products")
    .select("*, categories(*)")
    .eq("is_active", true)
    // "neq" solo descartaría también los productos sin SKU.
    .or(`sku.is.null,sku.neq.${PILOT_DIGITAL_1000_SKU}`)
    .order("name");

  if (categoria) {
    const category = categories?.find((item) => item.slug === categoria);
    if (category) {
      query = query.eq("category_id", category.id);
    }
  }

  const buscado = q?.replace(/[,()"\\%]/g, " ").trim();
  if (buscado) query = query.or(`name.ilike.%${buscado}%,short_description.ilike.%${buscado}%`);
  if (tipo && Object.hasOwn(TIPOS, tipo)) query = query.eq("product_type", tipo);

  const { data } = await query;
  const products = ((data ?? []) as Product[]).filter((p) =>
    ver === "destacados" ? p.is_featured
    : ver === "novedades" ? opcion(p.commerce, "show_new")
    : ver === "ofertas" ? opcion(p.commerce, "show_offer") || precioVigente(p) < Number(p.price)
    : true,
  );
  const activeCategory = categories?.find((item) => item.slug === categoria);
  const count = products?.length ?? 0;

  return (
    <div className="tp-container py-10 sm:py-12">
      <nav className="mb-4 text-sm text-muted">
        <Link href="/" className="transition hover:text-brand">
          Inicio
        </Link>
        <span className="mx-2 opacity-50">/</span>
        <span className="text-text-secondary">Productos</span>
        {activeCategory && (
          <>
            <span className="mx-2 opacity-50">/</span>
            <span className="text-text-secondary">{activeCategory.name}</span>
          </>
        )}
      </nav>

      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Catálogo</h1>
        <p className="mt-2 text-text-secondary">
          Productos disponibles en Tienda Pro.
        </p>
        <p className="mt-3 text-sm font-medium text-muted">
          {count} {count === 1 ? "producto" : "productos"}
          {activeCategory ? ` en ${activeCategory.name}` : ""}
        </p>
      </div>

      <Banners lugar="catalogo" />

      <form className="mb-4 flex flex-col gap-2 sm:flex-row">
        {categoria && <input type="hidden" name="categoria" value={categoria} />}
        <input name="q" defaultValue={q} placeholder="Buscar productos" aria-label="Buscar productos" className={`${campo} sm:max-w-xs`} />
        <select name="ver" defaultValue={ver ?? ""} aria-label="Ver" className={`${campo} sm:w-48`}>
          <option value="">Todo</option>
          <option value="destacados">Destacados</option>
          <option value="novedades">Novedades</option>
          <option value="ofertas">Ofertas</option>
        </select>
        <select name="tipo" defaultValue={tipo ?? ""} aria-label="Tipo" className={`${campo} sm:w-48`}>
          <option value="">Todos los tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="h-11 rounded-lg border border-border bg-surface px-4 text-sm font-semibold hover:border-brand">Buscar</button>
      </form>

      <div className="mb-8 rounded-[var(--radius-xl)] border border-border bg-surface p-4 shadow-[var(--shadow-sm)] sm:p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">Filtrar</p>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/productos"
            className={`rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium transition duration-200 ${
              !categoria
                ? "bg-brand text-white shadow-[var(--shadow-sm)]"
                : "border border-border bg-surface text-text-secondary hover:border-brand hover:text-brand"
            }`}
          >
            Todos
          </Link>
          {categories?.map((category) => (
            <Link
              key={category.id}
              href={`/productos?categoria=${category.slug}`}
              className={`rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium transition duration-200 ${
                categoria === category.slug
                  ? "bg-brand text-white shadow-[var(--shadow-sm)]"
                  : "border border-border bg-surface text-text-secondary hover:border-brand hover:text-brand"
              }`}
            >
              {category.name}
            </Link>
          ))}
          {categoria && (
            <Link
              href="/productos"
              className="rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium text-muted underline-offset-2 hover:text-foreground hover:underline"
            >
              Limpiar filtros
            </Link>
          )}
        </div>
      </div>

      {products && products.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No hay productos en esta vista"
          description="Probá otra categoría o volvé al catálogo completo para seguir explorando."
          actionHref="/productos"
          actionLabel="Ver todos los productos"
        />
      )}
    </div>
  );
}
