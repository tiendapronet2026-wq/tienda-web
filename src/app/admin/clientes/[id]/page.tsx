import Link from "next/link";
import { notFound } from "next/navigation";
import { agregarActividad, cambiarEtapa, crearOportunidad, guardarContacto } from "@/app/admin/actions/crm";
import { CrmForm } from "@/components/crm/CrmForm";
import { ActividadItem, Campo, EtapaBadge, Panel, Vacio, campo } from "@/components/crm/piezas";
import { requireAdmin } from "@/lib/auth/session";
import { CANAL_NOMBRE, CONVERSACION_ESTADO, ETAPA_NOMBRE, PEDIDO_ESTADO, fechaHora, nombreContacto, type Etapa } from "@/lib/crm/reglas";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/utils";

const nombreDe = (v: unknown) => (v as { name?: string } | null)?.name;

export default async function FichaClientePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const db = await createClient();
  const { data: c } = await db.from("crm_contacts").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();

  const [oportunidades, conversaciones, actividades, productos, pedidos, entregas, cupones] = await Promise.all([
    db.from("crm_opportunities").select("id, stage, lost_reason, order_id, created_at, products(name)").eq("contact_id", id).order("created_at", { ascending: false }),
    db.from("sales_conversations").select("id, channel, state, last_message_at").eq("contact_id", id).order("last_message_at", { ascending: false }),
    db.from("crm_activities").select("id, kind, body, due_at, done_at, created_at").eq("contact_id", id).order("created_at", { ascending: false }).limit(50),
    db.from("products").select("id, name").eq("is_active", true).order("name").limit(200),
    c.profile_id
      ? db.from("orders").select("id, status, total, created_at, payment_provider, mp_status, mp_fulfilled_at").eq("user_id", c.profile_id).order("created_at", { ascending: false }).limit(50)
      : { data: [] },
    c.profile_id
      ? db.from("digital_entitlements").select("id, status, granted_at, products(name)").eq("user_id", c.profile_id).order("created_at", { ascending: false }).limit(50)
      : { data: [] },
    db.from("crm_coupons").select("id, code, percent, expires_at, used_at, voided_at").eq("contact_id", id).order("created_at", { ascending: false }).limit(20),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <Link href="/admin/clientes" className="text-sm text-brand hover:underline">
          Volver a clientes
        </Link>
        <h1 className="mt-2 break-words text-3xl font-bold tracking-tight">{nombreContacto(c)}</h1>
        <p className="mt-1 text-sm text-muted">
          Origen: {CANAL_NOMBRE[c.source]} · Desde el {fechaHora(c.created_at)} · {c.profile_id ? "Con cuenta en la tienda" : "Sin cuenta en la tienda"}
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel titulo="Oportunidades">
            {oportunidades.data?.length ? (
              <ul className="mb-5">
                {oportunidades.data.map((o) => (
                  <li key={o.id} className="border-b border-border py-3 text-sm last:border-0">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-semibold">{nombreDe(o.products) ?? "Sin producto definido"}</span>
                        <span className="text-muted">
                          {fechaHora(o.created_at)}
                          {o.lost_reason ? ` · ${o.lost_reason}` : ""}
                        </span>
                      </span>
                      <EtapaBadge etapa={o.stage as Etapa} />
                    </div>
                    {o.order_id ? (
                      <Link href={`/admin/pedidos/${o.order_id}`} className="mt-1 inline-block text-brand hover:underline">
                        Ver pedido
                      </Link>
                    ) : (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-brand">Cambiar etapa</summary>
                        <CrmForm accion={cambiarEtapa} boton="Guardar etapa" secundario className="mt-3">
                          <input type="hidden" name="id" value={o.id} />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <select name="stage" aria-label="Etapa" defaultValue={o.stage === "consulta" ? "interesado" : "consulta"} className={campo}>
                              {(["consulta", "interesado", "perdida"] as const).filter((e) => e !== o.stage).map((e) => (
                                <option key={e} value={e}>{ETAPA_NOMBRE[e]}</option>
                              ))}
                            </select>
                            <input name="lost_reason" aria-label="Motivo si se perdió" placeholder="Motivo si se perdió" maxLength={300} className={campo} />
                          </div>
                        </CrmForm>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            <CrmForm accion={crearOportunidad} boton="Nueva oportunidad" secundario>
              <input type="hidden" name="contact_id" value={id} />
              <select name="product_id" aria-label="Producto de interés" className={campo}>
                <option value="">Producto a definir</option>
                {productos.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </CrmForm>
          </Panel>

          <Panel titulo="Pedidos y pagos">
            {!pedidos.data?.length ? (
              <Vacio>Todavía no hizo pedidos.</Vacio>
            ) : (
              <ul>
                {pedidos.data.map((p) => (
                  <li key={p.id} className="border-b border-border last:border-0">
                    <Link href={`/admin/pedidos/${p.id}`} className="flex justify-between gap-3 py-3 text-sm hover:text-brand">
                      <span>
                        <span className="font-semibold">{PEDIDO_ESTADO[p.status] ?? p.status}</span>
                        <span className="block text-muted">
                          {p.mp_fulfilled_at ? `Pago acreditado el ${fechaHora(p.mp_fulfilled_at)}` : `Creado el ${fechaHora(p.created_at)}`}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums">{formatPrice(Number(p.total))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel titulo="Productos digitales entregados">
            {!entregas.data?.length ? (
              <Vacio>Todavía no tiene accesos entregados.</Vacio>
            ) : (
              <ul className="text-sm">
                {entregas.data.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3 border-b border-border py-3 last:border-0">
                    <span className="font-semibold">{nombreDe(e.products) ?? "Producto digital"}</span>
                    <span className="text-muted">
                      {e.status === "active" ? `Acceso desde ${fechaHora(e.granted_at)}` : e.status === "revoked" ? "Acceso retirado" : "Pendiente"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel titulo="Notas y seguimientos">
            <CrmForm accion={agregarActividad} boton="Guardar">
              <input type="hidden" name="contact_id" value={id} />
              <textarea name="body" required maxLength={2000} rows={3} aria-label="Nota o seguimiento" placeholder="Qué pasó o qué hay que hacer" className={`${campo} h-auto py-2`} />
              <Campo label="Recordar el día (opcional)" name="due_date" type="date" />
            </CrmForm>
            <ul className="mt-4">{actividades.data?.map((a) => <ActividadItem key={a.id} a={a} />)}</ul>
          </Panel>

          {cupones.data?.length ? (
            <Panel titulo="Descuentos">
              <ul className="text-sm">
                {cupones.data.map((d) => (
                  <li key={d.id} className="flex flex-wrap justify-between gap-2 border-b border-border py-2 last:border-0">
                    <span className="font-mono">{d.code}</span>
                    <span className="text-muted">
                      {d.percent}% ·{" "}
                      {d.used_at ? `Usado el ${fechaHora(d.used_at)}` : d.voided_at ? "Anulado" : new Date(d.expires_at) < new Date() ? "Vencido" : `Vence el ${fechaHora(d.expires_at)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          <Panel titulo="Conversaciones">
            {!conversaciones.data?.length ? (
              <Vacio>No hay conversaciones registradas.</Vacio>
            ) : (
              <ul>
                {conversaciones.data.map((v) => (
                  <li key={v.id}>
                    <Link href={`/admin/bandeja?c=${v.id}`} className="flex justify-between gap-3 py-2 text-sm hover:text-brand">
                      <span className="font-semibold">{CANAL_NOMBRE[v.channel]}</span>
                      <span className="text-muted">{CONVERSACION_ESTADO[v.state] ?? v.state} · {fechaHora(v.last_message_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel titulo="Datos de contacto">
            <CrmForm accion={guardarContacto} boton="Guardar datos" secundario>
              <input type="hidden" name="id" value={id} />
              <Campo label="Nombre" name="full_name" defaultValue={c.full_name} required />
              <Campo label="Teléfono" name="phone" type="tel" defaultValue={c.phone ?? ""} />
              <Campo label="Correo" name="email" type="email" defaultValue={c.email ?? ""} />
            </CrmForm>
          </Panel>
        </div>
      </div>
    </div>
  );
}
