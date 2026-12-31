import type { ReactNode } from "react";
import { ProductImage } from "@/components/ProductImage";
import { Badge } from "@/components/ui/Badge";
import { opcion, precioVigente } from "@/lib/productos/ficha";
import { formatPrice } from "@/lib/utils";
import type { Product } from "@/types/database";

export type MedioPublico = { id: string; kind: string; url: string };

export function Precio({ p, grande = false }: { p: Product; grande?: boolean }) {
  const vigente = precioVigente(p);
  const tachado = vigente < Number(p.price) ? Number(p.price) : Number(p.compare_at_price ?? 0);
  return (
    <p className={`flex flex-wrap items-baseline gap-2 font-bold tracking-tight text-brand ${grande ? "text-3xl" : "text-2xl"}`}>
      {formatPrice(vigente)}
      {tachado > vigente && <s className="text-base font-medium text-muted">{formatPrice(tachado)}</s>}
    </p>
  );
}

const enlaceWhatsApp = (nombre: string, frase: string) => {
  const numero = process.env.TIENDAPRO_WHATSAPP_PUBLICO?.replace(/\D/g, "");
  return numero ? `https://wa.me/${numero}?text=${encodeURIComponent(`${frase}: ${nombre}`)}` : null;
};

/** La misma ficha en la tienda, en el enlace de compra y en la vista previa. `accion` es el botón de compra. */
export function DetalleProducto({ p, medios, accion }: { p: Product; medios: MedioPublico[]; accion?: ReactNode }) {
  const imagenes = medios.filter((m) => m.kind !== "muestra" && m.kind !== "redes" && !m.url.endsWith(".pdf"));
  const muestras = medios.filter((m) => m.kind === "muestra");
  const consulta = opcion(p.commerce, "show_whatsapp") ? enlaceWhatsApp(p.name, "Hola, quiero consultar por") : null;
  const presupuesto = opcion(p.commerce, "allow_quote") ? enlaceWhatsApp(p.name, "Hola, quiero pedir un presupuesto de") : null;
  const agotado = p.track_stock && p.stock <= 0 && p.attributes?.made_to_order !== true;
  const incluye = String(p.attributes?.pack_items ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const detalle = [["Marca", p.brand], ["Colores", p.attributes?.colors], ["Medidas", p.attributes?.sizes], ["Materiales", p.attributes?.materials], ["Variantes", p.attributes?.variants], ["Envío", p.attributes?.shipping_notes]]
    .filter(([, v]) => v);
  const boton = "inline-flex h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-semibold hover:border-brand hover:text-brand";

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <div>
        <div className="relative aspect-square overflow-hidden rounded-[var(--radius-xl)] border border-border bg-surface-muted">
          <ProductImage src={p.image_url} alt={p.name} className="object-contain" sizes="(max-width: 1024px) 100vw, 50vw" priority />
        </div>
        {imagenes.length > 0 && (
          <ul className="mt-3 flex gap-2 overflow-x-auto">
            {imagenes.map((m) => (
              <li key={m.id}>
                <a href={m.url} target="_blank" rel="noopener noreferrer" className="relative block h-20 w-20 overflow-hidden rounded-lg border border-border">
                  <ProductImage src={m.url} alt={`Imagen de ${p.name}`} className="object-cover" sizes="80px" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {p.categories && <Badge tone="brand">{p.categories.name}</Badge>}
          {opcion(p.commerce, "show_new") && <Badge tone="beta">Novedad</Badge>}
          {agotado && <Badge tone="soldout">Agotado</Badge>}
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{p.name}</h1>
        <Precio p={p} grande />
        {p.short_description && <p className="text-text-secondary">{p.short_description}</p>}
        {accion}
        <div className="flex flex-wrap gap-2">
          {consulta && <a href={consulta} target="_blank" rel="noopener noreferrer" className={boton}>Consultar por WhatsApp</a>}
          {presupuesto && <a href={presupuesto} target="_blank" rel="noopener noreferrer" className={boton}>Pedir presupuesto</a>}
          {muestras.map((m, i) => (
            <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer" className={boton}>Muestra gratis{muestras.length > 1 ? ` ${i + 1}` : ""}</a>
          ))}
        </div>
        {p.description && <p className="whitespace-pre-line leading-relaxed text-text-secondary">{p.description}</p>}
        {incluye.length > 0 && (
          <div>
            <h2 className="font-semibold">Incluye</h2>
            <ul className="mt-1 list-disc pl-5 text-sm text-text-secondary">{incluye.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        )}
        {detalle.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {detalle.map(([k, v]) => <div key={String(k)} className="contents"><dt className="font-medium">{String(k)}</dt><dd className="text-text-secondary">{String(v)}</dd></div>)}
          </dl>
        )}
      </div>
    </div>
  );
}
