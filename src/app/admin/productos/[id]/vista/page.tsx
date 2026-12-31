import Link from "next/link";
import { notFound } from "next/navigation";
import { DetalleProducto, type MedioPublico } from "@/components/store/DetalleProducto";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Product } from "@/types/database";

export default async function VistaPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = await createClient();
  const [{ data: p }, { data: medios }] = await Promise.all([
    db.from("products").select("*, categories(*)").eq("id", id).maybeSingle<Product>(),
    db.from("product_media").select("id, kind, url").eq("product_id", id).order("position"),
  ]);
  if (!p) notFound();
  return (
    <div className="space-y-4">
      <Link href={`/admin/productos/${id}`} className="text-sm text-brand hover:underline">← Volver a la ficha</Link>
      <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning">Vista previa. El botón de compra no aparece acá.</p>
      <DetalleProducto p={p} medios={(medios ?? []) as MedioPublico[]} />
    </div>
  );
}
