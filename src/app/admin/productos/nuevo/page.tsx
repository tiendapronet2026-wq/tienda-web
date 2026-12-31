import Link from "next/link";
import { crearProducto } from "@/app/admin/actions/ficha";
import { CrmForm } from "@/components/crm/CrmForm";
import { Campo, campo, Panel } from "@/components/crm/piezas";
import { requireAdmin } from "@/lib/auth/session";
import { TIPOS } from "@/lib/productos/ficha";
import { createClient } from "@/lib/supabase/server";

export default async function NewProductPage() {
  await requireAdmin();
  const { data: categories } = await (await createClient()).from("categories").select("id, name").order("name");

  return (
    <div className="max-w-2xl space-y-4">
      <Link href="/admin/productos" className="text-sm text-brand hover:underline">← Volver a productos</Link>
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Nuevo producto</h1>
      <Panel titulo="Empezá por lo básico">
        <CrmForm accion={crearProducto} boton="Crear y seguir">
          <Campo label="Nombre comercial" name="name" required maxLength={160} />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">Tipo de producto
              <select name="product_type" className={`mt-1 ${campo}`}>
                {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">Categoría
              <select name="category_id" className={`mt-1 ${campo}`}>
                <option value="">Sin categoría</option>
                {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <Campo label="Precio de venta (se puede cargar después)" name="price" type="number" min="0" step="0.01" />
            <Campo label="SKU (vacío: automático)" name="sku" maxLength={60} />
          </div>
          <Campo label="Descripción breve" name="short_description" maxLength={300} />
          <p className="text-sm text-muted">Queda en borrador. En el paso siguiente subís los archivos y las imágenes.</p>
        </CrmForm>
      </Panel>
    </div>
  );
}
