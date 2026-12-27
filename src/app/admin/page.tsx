import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/session";
import { ActividadItem, EtapaBadge, Panel, Vacio, type Actividad } from "@/components/crm/piezas";
import { ETAPAS, ETAPA_NOMBRE, fechaHora, nombreContacto, type Etapa } from "@/lib/crm/reglas";
import { formatPrice } from "@/lib/utils";

type Resumen = {
  etapas: Partial<Record<Etapa, number>>;
  sin_atender: number;
  seguimientos_vencidos: number;
  ventas_mes: number;
  cobrado_mes: number;
  pagados_sin_entrega: number;
};
type Contacto = { full_name: string; phone: string | null; email: string | null; source: string };

export default async function AdminInicioPage({ searchParams }: { searchParams: Promise<{ etapa?: string }> }) {
  await requireAdmin();
  const { etapa } = await searchParams;
  const filtro = ETAPAS.find((e) => e === etapa);
  const supabase = await createClient();

  let oportunidades = supabase
    .from("crm_opportunities")
    .select("id, stage, updated_at, contact_id, crm_contacts!contact_id(full_name, phone, email, source), products(name)")
    .order("updated_at", { ascending: false })
    .limit(30);
  oportunidades = filtro ? oportunidades.eq("stage", filtro) : oportunidades.not("stage", "in", "(entregado,perdida)");

  const [resumen, lista, pendientes, stock] = await Promise.all([
    supabase.rpc("crm_summary"),
    oportunidades,
    supabase
      .from("crm_activities")
      .select("id, kind, body, due_at, done_at, created_at, contact_id, crm_contacts!contact_id(full_name, phone, email, source)")
      .is("done_at", null)
      .not("due_at", "is", null)
      .order("due_at")
      .limit(10),
    supabase
      .from("products")
      .select("id, name, stock")
      .eq("track_stock", true)
      .eq("is_active", true)
      .lte("stock", 5)
      .limit(5),
  ]);
  const r = resumen.data as Resumen | null;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Inicio</h1>

      {resumen.error || !r ? (
        <p className="rounded-[var(--radius-lg)] bg-warning-soft p-4 text-sm text-warning">
          Los indicadores no están disponibles. Falta aplicar la actualización del CRM en la base de datos.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Dato nombre="Esperan respuesta" valor={r.sin_atender} href="/admin/bandeja" alerta={r.sin_atender > 0} />
            <Dato nombre="Seguimientos vencidos" valor={r.seguimientos_vencidos} href="#seguimientos" alerta={r.seguimientos_vencidos > 0} />
            <Dato nombre="Pagados sin entrega" valor={r.pagados_sin_entrega} href="/admin?etapa=pagado" alerta={r.pagados_sin_entrega > 0} />
            <Dato nombre="Ventas del mes" valor={r.ventas_mes} href="/admin/pedidos" />
            <Dato nombre="Cobrado en el mes" valor={formatPrice(Number(r.cobrado_mes))} href="/admin/pedidos" />
          </dl>

          <nav aria-label="Etapas de venta" className="flex gap-2 overflow-x-auto pb-1">
            <Etapita href="/admin" activa={!filtro}>
              En curso
            </Etapita>
            {ETAPAS.map((e) => (
              <Etapita key={e} href={`/admin?etapa=${e}`} activa={filtro === e}>
                {ETAPA_NOMBRE[e]} <span className="tabular-nums opacity-70">{r.etapas[e] ?? 0}</span>
              </Etapita>
            ))}
          </nav>
        </>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel titulo={filtro ? `Oportunidades: ${ETAPA_NOMBRE[filtro]}` : "Oportunidades en curso"}>
          {!lista.data?.length ? (
            <Vacio>No hay oportunidades en esta etapa.</Vacio>
          ) : (
            <ul>
              {lista.data.map((o) => (
                <li key={o.id} className="border-b border-border last:border-0">
                  <Link href={`/admin/clientes/${o.contact_id}`} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-surface-muted/60">
                    <span className="min-w-0 text-sm">
                      <span className="block truncate font-semibold text-foreground">
                        {nombreContacto(o.crm_contacts as unknown as Contacto)}
                      </span>
                      <span className="block truncate text-muted">
                        {(o.products as unknown as { name: string } | null)?.name ?? "Sin producto definido"} · {fechaHora(o.updated_at)}
                      </span>
                    </span>
                    <EtapaBadge etapa={o.stage as Etapa} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-6" id="seguimientos">
          <Panel titulo="Seguimientos">
            {!pendientes.data?.length ? (
              <Vacio>No hay seguimientos pendientes.</Vacio>
            ) : (
              <ul>
                {pendientes.data.map((a) => (
                  <ActividadItem
                    key={a.id}
                    a={a as Actividad}
                    encabezado={
                      <Link href={`/admin/clientes/${a.contact_id}`} className="font-semibold text-brand hover:underline">
                        {nombreContacto(a.crm_contacts as unknown as Contacto)}
                      </Link>
                    }
                  />
                ))}
              </ul>
            )}
          </Panel>
          {Boolean(stock.data?.length) && (
            <Panel titulo="Stock bajo">
              <ul className="space-y-2 text-sm">
                {stock.data!.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <Link href={`/admin/productos/${p.id}`} className="text-brand hover:underline">
                      {p.name}
                    </Link>
                    <span className="tabular-nums">{p.stock}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function Dato({ nombre, valor, href, alerta = false }: { nombre: string; valor: number | string; href: string; alerta?: boolean }) {
  return (
    <Link href={href} className="flex flex-col-reverse justify-end rounded-[var(--radius-lg)] border border-border bg-surface p-4 hover:border-brand">
      <dt className="mt-1 text-sm text-muted">{nombre}</dt>
      <dd className={`text-2xl font-bold tabular-nums ${alerta ? "text-error" : "text-foreground"}`}>{valor}</dd>
    </Link>
  );
}

function Etapita({ href, activa, children }: { href: string; activa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activa ? "page" : undefined}
      className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${activa ? "border-brand bg-brand-soft text-brand" : "border-border bg-surface text-text-secondary hover:border-brand"}`}
    >
      {children}
    </Link>
  );
}
