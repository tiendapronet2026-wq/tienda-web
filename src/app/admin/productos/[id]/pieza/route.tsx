import { ImageResponse } from "next/og";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const MEDIDAS = { publicacion: [1080, 1080], historia: [1080, 1920] } as const;

const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-AR")}`;

/** Borrador de pieza para redes, hecho con los datos de la ficha. Solo para administradores; no publica nada. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = await createClient();
  const { data: p } = await db.from("products")
    .select("name, price, promo_price, promo_starts_at, promo_ends_at, image_url, fulfillment_type").eq("id", id).maybeSingle();
  if (!p) return new Response("No existe", { status: 404 });
  if (p.fulfillment_type === "digital") {
    const { data: licencias } = await db.from("digital_inventory").select("rights_status").eq("product_id", id);
    if (!(licencias ?? []).some((l) => ["acreditado", "propio"].includes(l.rights_status))) {
      return new Response("Sin derecho de venta acreditado", { status: 403 });
    }
  }

  const ahora = Date.now();
  const enOferta = p.promo_price != null && Number(p.promo_price) < Number(p.price)
    && (!p.promo_starts_at || Date.parse(p.promo_starts_at) <= ahora) && (!p.promo_ends_at || Date.parse(p.promo_ends_at) > ahora);
  const precio = Number(enOferta ? p.promo_price : p.price);
  // El generador no dibuja WebP: en ese caso la pieza sale sin foto.
  const foto = /\.(png|jpe?g)(\?|$)/i.test(p.image_url ?? "") ? new URL(p.image_url!, request.url).toString() : null;
  const formato = new URL(request.url).searchParams.get("formato") === "historia" ? "historia" : "publicacion";
  const [width, height] = MEDIDAS[formato];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "#ffffff", background: "linear-gradient(150deg, #07111f 0%, #0b2a52 60%, #0a8f5c 130%)" }}>
        <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>
          TIENDA <span style={{ color: "#2ee58f", marginLeft: 14 }}>PRO</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 40 }}>
          {foto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" width={formato === "historia" ? 936 : 440} height={formato === "historia" ? 936 : 440} style={{ objectFit: "cover", borderRadius: 32 }} />
          )}
          <div style={{ display: "flex", fontSize: p.name.length > 45 ? 60 : 82, fontWeight: 800, lineHeight: 1.05 }}>{p.name}</div>
          {precio > 0 && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 24 }}>
              <span style={{ fontSize: 76, fontWeight: 800, color: "#2ee58f" }}>{pesos(precio)}</span>
              {enOferta && <span style={{ fontSize: 40, textDecoration: "line-through", opacity: 0.7 }}>{pesos(Number(p.price))}</span>}
            </div>
          )}
        </div>
        <div style={{ display: "flex", fontSize: 38, opacity: 0.85 }}>Escribinos por WhatsApp</div>
      </div>
    ),
    { width, height, headers: { "Cache-Control": "private, no-store" } },
  );
}
