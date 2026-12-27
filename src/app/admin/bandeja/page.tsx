import Link from "next/link";
import { accionConversacion, responderConversacion } from "@/app/admin/actions/crm";
import { CrmForm } from "@/components/crm/CrmForm";
import { Vacio, campo } from "@/components/crm/piezas";
import { requireAdmin } from "@/lib/auth/session";
import { CANAL_NOMBRE, CONVERSACION_ESTADO, dentroDeVentana, fechaHora, horasDeVentana, nombreContacto } from "@/lib/crm/reglas";
import { isFacebookSalesEnabled, isWhatsAppReplyEnabled } from "@/lib/sales/flags";
import { createClient } from "@/lib/supabase/server";

const SELECT = "id, channel, state, handoff_requested, last_message_at, contact_id, crm_contacts!contact_id(full_name, phone, email, source)";
type Fila = {
  id: string;
  channel: string;
  state: string;
  handoff_requested: boolean;
  last_message_at: string;
  contact_id: string | null;
  crm_contacts: { full_name: string; phone: string | null; email: string | null; source: string } | null;
};

export default async function BandejaPage({ searchParams }: { searchParams: Promise<{ c?: string; canal?: string }> }) {
  await requireAdmin();
  const { c, canal } = await searchParams;
  const db = await createClient();

  let consulta = db.from("sales_conversations").select(SELECT).order("last_message_at", { ascending: false }).limit(100);
  if (canal === "whatsapp_business" || canal === "facebook_messenger") consulta = consulta.eq("channel", canal);
  const [lista, elegida, mensajes] = await Promise.all([
    consulta,
    c ? db.from("sales_conversations").select(SELECT).eq("id", c).maybeSingle() : { data: null },
    c
      ? db.from("sales_messages").select("id, direction, text, created_at").eq("conversation_id", c).order("created_at", { ascending: false }).limit(100)
      : { data: [] },
  ]);
  const filas = (lista.data ?? []) as unknown as Fila[];
  const actual = elegida.data as unknown as Fila | null;
  const hilo = mensajes.data ?? [];
  const espera = (f: Fila) => f.state !== "closed" && (f.handoff_requested || f.state === "handoff");

  const ultimoEntrante = hilo.find((m) => m.direction === "inbound")?.created_at;
  const horas = horasDeVentana(ultimoEntrante);
  let aviso: string | null = null;
  if (actual) {
    const encendido = actual.channel === "whatsapp_business" ? isWhatsAppReplyEnabled() : isFacebookSalesEnabled();
    if (!encendido) aviso = "El envío está apagado hasta que se autorice el canal.";
    else if (!dentroDeVentana(ultimoEntrante))
      aviso = "Pasaron más de 24 horas desde su último mensaje. Escribirle ahora puede tener costo.";
  }

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">Bandeja</h1>
      <nav aria-label="Canal" className="flex gap-2">
        {[["", "Todas"], ["whatsapp_business", "WhatsApp"], ["facebook_messenger", "Facebook"]].map(([valor, nombre]) => (
          <Link
            key={valor}
            href={valor ? `/admin/bandeja?canal=${valor}` : "/admin/bandeja"}
            aria-current={(canal ?? "") === valor ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm font-medium ${(canal ?? "") === valor ? "border-brand bg-brand-soft text-brand" : "border-border bg-surface text-text-secondary"}`}
          >
            {nombre}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className={actual ? "hidden lg:block" : ""}>
          {lista.error ? (
            <p className="text-sm text-error">No se pudieron cargar las conversaciones.</p>
          ) : !filas.length ? (
            <Vacio>Todavía no llegaron mensajes.</Vacio>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-xl)] border border-border bg-surface">
              {filas.map((f) => (
                <li key={f.id}>
                  <Link
                    href={`/admin/bandeja?c=${f.id}${canal ? `&canal=${canal}` : ""}`}
                    aria-current={f.id === c ? "true" : undefined}
                    className={`block px-4 py-3 text-sm ${f.id === c ? "bg-brand-soft" : "hover:bg-surface-muted/60"}`}
                  >
                    <span className="block truncate font-semibold text-foreground">{nombreContacto(f.crm_contacts ?? { source: f.channel })}</span>
                    <span className="text-muted">{CANAL_NOMBRE[f.channel]} · {fechaHora(f.last_message_at)}</span>
                    <span className={`block text-xs font-semibold ${espera(f) ? "text-error" : "text-muted"}`}>
                      {espera(f) ? "Espera respuesta" : (CONVERSACION_ESTADO[f.state] ?? f.state)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {actual ? (
          <section className="rounded-[var(--radius-xl)] border border-border bg-surface">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
              <div>
                <Link href="/admin/bandeja" className="text-sm text-brand lg:hidden">Volver</Link>
                <h2 className="font-semibold">{nombreContacto(actual.crm_contacts ?? { source: actual.channel })}</h2>
                {actual.contact_id && <Link href={`/admin/clientes/${actual.contact_id}`} className="text-sm text-brand hover:underline">Ver ficha</Link>}
              </div>
              <form action={accionConversacion} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={actual.id} />
                <button name="accion" value={espera(actual) ? "liberar" : "tomar"} className="h-9 rounded-lg border border-border px-3 text-sm font-semibold hover:border-brand">
                  {espera(actual) ? "Devolver al asistente" : "Atender yo"}
                </button>
                {actual.state !== "closed" && (
                  <button name="accion" value="cerrar" className="h-9 rounded-lg px-3 text-sm font-semibold text-text-secondary hover:bg-surface-muted">Cerrar</button>
                )}
              </form>
            </header>
            <ol className="flex max-h-[55vh] flex-col-reverse gap-3 overflow-y-auto p-4">
              {hilo.map((m) => (
                <li key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${m.direction === "inbound" ? "self-start bg-surface-muted" : "self-end bg-brand-soft"}`}>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  <p className="mt-1 text-xs text-muted">
                    <span className="sr-only">{m.direction === "inbound" ? "Cliente" : "Tienda Pro"} </span>
                    {fechaHora(m.created_at)}
                  </p>
                </li>
              ))}
            </ol>
            <div className="border-t border-border p-4">
              {aviso && <p className="mb-3 text-sm text-warning">{aviso}</p>}
              {!aviso && (
                <p className="mb-3 text-sm text-muted">
                  {horas ? `Quedan ${horas} h para responder sin costo.` : "Queda menos de 1 h para responder sin costo."}
                </p>
              )}
              <CrmForm key={actual.id} accion={responderConversacion} boton="Enviar" deshabilitado={Boolean(aviso)}>
                <input type="hidden" name="id" value={actual.id} />
                <textarea name="text" required maxLength={2000} rows={2} disabled={Boolean(aviso)} aria-label="Respuesta" placeholder="Escribí tu respuesta" className={`${campo} h-auto py-2 disabled:opacity-60`} />
              </CrmForm>
            </div>
          </section>
        ) : (
          filas.length > 0 && <p className="hidden self-center text-center text-sm text-muted lg:block">Elegí una conversación.</p>
        )}
      </div>
    </div>
  );
}
