import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AddToCartButton } from "@/components/AddToCartButton";
import { ProductCard } from "@/components/ProductCard";
import { Banners } from "@/components/store/Banners";
import { DetalleProducto, type MedioPublico } from "@/components/store/DetalleProducto";
import { opcion } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";
import { PILOT_DIGITAL_1000_PATH } from "@/lib/digital/constants";
import { isPilotDigital1000Enabled, isPilotDigital1000Slug } from "@/lib/digital/pilot-digital-1000";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (isPilotDigital1000Slug(slug)) {
    if (!isPilotDigital1000Enabled()) notFound();
    redirect(PILOT_DIGITAL_1000_PATH);
  }
  const supabase = await createClient();

  const { data: product } = await supabase
    .from("products")
    .select("*, categories(*)")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (!product) notFound();

  const { data: medios } = await supabase.from("product_media").select("id, kind, url").eq("product_id", product.id).order("position");

  const outOfStock =
    product.fulfillment_type !== "digital" && product.track_stock && product.stock <= 0;

  let related: typeof product[] = [];
  if (product.category_id) {
    const { data } = await supabase
      .from("products")
      .select("*, categories(*)")
      .eq("is_active", true)
      .eq("category_id", product.category_id)
      .neq("id", product.id)
      .limit(4);
    related = data ?? [];
  }

  return (
    <div className="tp-container py-10 sm:py-12">
      <nav className="mb-6 text-sm text-muted">
        <Link href="/" className="transition hover:text-brand">
          Inicio
        </Link>
        <span className="mx-2 opacity-50">/</span>
        <Link href="/productos" className="transition hover:text-brand">
          Productos
        </Link>
        {product.categories && (
          <>
            <span className="mx-2 opacity-50">/</span>
            <Link
              href={`/productos?categoria=${product.categories.slug}`}
              className="transition hover:text-brand"
            >
              {product.categories.name}
            </Link>
          </>
        )}
        <span className="mx-2 opacity-50">/</span>
        <span className="text-text-secondary">{product.name}</span>
      </nav>

      <Banners lugar="producto" productId={product.id} />

      <DetalleProducto
        p={product}
        medios={(medios ?? []) as MedioPublico[]}
        accion={opcion(product.commerce, "allow_cart") ? <AddToCartButton productId={product.id} disabled={outOfStock} /> : null}
      />

      {related.length > 0 && (
        <section className="mt-16 border-t border-border pt-12">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Productos relacionados</h2>
          <p className="mt-2 text-sm text-text-secondary">Más opciones de la misma categoría.</p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
