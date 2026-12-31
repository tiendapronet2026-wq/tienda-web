import { createClient } from "@/lib/supabase/server";

export type Banner = { id: string; title: string; subtitle: string | null; image_url: string | null; template: string };

const PLANTILLAS: Record<string, string> = {
  marca: "bg-brand text-white",
  oferta: "bg-brand-accent text-foreground",
  oscura: "bg-background-dark text-white",
};

export function BannerVista({ b, href }: { b: Banner; href?: string }) {
  const contenido = (
    <>
      {b.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.image_url} alt="" className="h-32 w-full object-cover sm:h-36 sm:w-56" />
      )}
      <span className="block p-5">
        <span className="block text-xl font-bold tracking-tight">{b.title}</span>
        {b.subtitle && <span className="mt-1 block text-sm opacity-90">{b.subtitle}</span>}
      </span>
    </>
  );
  const clase = `flex flex-col overflow-hidden rounded-[var(--radius-xl)] sm:flex-row sm:items-center ${PLANTILLAS[b.template] ?? PLANTILLAS.marca}`;
  return href ? <a href={href} className={clase}>{contenido}</a> : <div className={clase}>{contenido}</div>;
}

/** Promociones propias de la tienda. La base ya filtra las apagadas y las vencidas. */
export async function Banners({ lugar, productId }: { lugar: "inicio" | "catalogo" | "producto"; productId?: string }) {
  const supabase = await createClient();
  let query = supabase.from("store_banners").select("id, title, subtitle, image_url, template, starts_at, ends_at")
    .eq("placement", lugar).eq("active", true).order("created_at", { ascending: false }).limit(10);
  if (lugar === "producto") query = query.or(`product_id.is.null,product_id.eq.${productId}`);
  const { data } = await query;
  // El administrador puede leer todo por RLS: en la tienda igual se respeta la vigencia.
  const ahora = Date.now();
  const vigentes = (data ?? []).filter((b) => (!b.starts_at || Date.parse(b.starts_at) <= ahora) && (!b.ends_at || Date.parse(b.ends_at) > ahora)).slice(0, 3);
  if (!vigentes.length) return null;
  return (
    <div className="mb-8 grid gap-3">
      {vigentes.map((b) => <BannerVista key={b.id} b={b} href={`/promo/${b.id}`} />)}
    </div>
  );
}
