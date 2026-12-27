import Link from "next/link";
import { guardarContacto } from "@/app/admin/actions/crm";
import { CrmForm } from "@/components/crm/CrmForm";
import { Campo, Vacio, campo } from "@/components/crm/piezas";
import { requireAdmin } from "@/lib/auth/session";
import { CANAL_NOMBRE, fechaHora, nombreContacto, terminoBusqueda } from "@/lib/crm/reglas";
import { createClient } from "@/lib/supabase/server";

export default async function AdminClientesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = terminoBusqueda((await searchParams).q);
  const supabase = await createClient();
  let consulta = supabase
    .from("crm_contacts")
    .select("id, full_name, phone, email, source, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(100);
  if (q) consulta = consulta.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
  const { data, count, error } = await consulta;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Clientes</h1>

      <form className="flex gap-2">
        <input name="q" defaultValue={q} aria-label="Buscar cliente" placeholder="Nombre, teléfono o correo" className={campo} />
        <button className="h-11 rounded-[var(--radius-md)] bg-brand px-5 text-sm font-semibold text-white">Buscar</button>
      </form>

      <details className="rounded-[var(--radius-xl)] border border-border bg-surface p-5">
        <summary className="cursor-pointer text-sm font-semibold text-brand">Agregar cliente</summary>
        <CrmForm accion={guardarContacto} boton="Agregar" className="mt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo label="Nombre" name="full_name" required />
            <Campo label="Teléfono" name="phone" type="tel" />
            <Campo label="Correo" name="email" type="email" />
          </div>
        </CrmForm>
      </details>

      {error ? (
        <p className="text-sm text-error">No se pudieron cargar los clientes.</p>
      ) : !data?.length ? (
        <Vacio>{q ? "Ningún cliente coincide con la búsqueda." : "Todavía no hay clientes."}</Vacio>
      ) : (
        <>
          <ul className="divide-y divide-border rounded-[var(--radius-xl)] border border-border bg-surface">
            {data.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/clientes/${c.id}`} className="flex items-center justify-between gap-4 px-5 py-4 text-sm hover:bg-surface-muted/60">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-foreground">{nombreContacto(c)}</span>
                    <span className="block truncate text-muted">{[c.phone, c.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted">
                    {CANAL_NOMBRE[c.source]}
                    <br />
                    {fechaHora(c.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {(count ?? 0) > data.length && <Vacio>Se muestran los últimos {data.length} de {count}. Usá la búsqueda para ver el resto.</Vacio>}
        </>
      )}
    </div>
  );
}
