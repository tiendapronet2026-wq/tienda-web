import { ProductCard } from "@/components/ProductCard";
import { Banners } from "@/components/store/Banners";
import { ButtonLink } from "@/components/ui/Button";
import { opcion, precioVigente } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/types/database";

/** Inicio de la tienda abierta: solo muestra lo que el dueño publicó. */
export async function InicioTienda() {
  const supabase = await createClient();
  const [{ data }, { data: categorias }] = await Promise.all([
    supabase.from("products").select("*, categories(*)").eq("is_active", true).eq("status", "publicado").order("created_at", { ascending: false }).limit(60),
    supabase.from("categories").select("id, name, slug").eq("is_active", true).order("sort_order"),
  ]);
  const productos = (data ?? []) as Product[];
  const bloques: [string, Product[]][] = [
    ["Destacados", productos.filter((p) => p.is_featured)],
    ["Ofertas", productos.filter((p) => opcion(p.commerce, "show_offer") || precioVigente(p) < Number(p.price))],
    ["Novedades", productos.filter((p) => opcion(p.commerce, "show_new"))],
  ];
  const resto = bloques.every(([, l]) => !l.length);

  return (
    <div className="tp-container py-8 sm:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Tienda Pro</h1>
      <p className="mt-2 max-w-xl text-text-secondary">Productos digitales y más, para descargar o recibir.</p>
      <nav aria-label="Categorías" className="my-5 flex gap-2 overflow-x-auto">
        {categorias?.map((c) => (
          <ButtonLink key={c.id} href={`/productos?categoria=${c.slug}`} variant="outline" size="sm" className="shrink-0">{c.name}</ButtonLink>
        ))}
        <ButtonLink href="/productos" size="sm" className="shrink-0">Ver todo</ButtonLink>
      </nav>
      <Banners lugar="inicio" />
      {(resto ? ([["Productos", productos.slice(0, 8)]] as [string, Product[]][]) : bloques).map(([titulo, lista]) =>
        lista.length ? (
          <section key={titulo} className="mb-10">
            <h2 className="mb-4 text-xl font-bold tracking-tight">{titulo}</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {lista.slice(0, 8).map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
}
