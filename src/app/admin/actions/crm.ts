"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { cambioManualPermitido, dentroDeVentana, type Etapa } from "@/lib/crm/reglas";
import { closeSalesConversation, recordOutboundMessage } from "@/lib/sales/conversation-repository";
import { isFacebookSalesEnabled, isWhatsAppSalesEnabled } from "@/lib/sales/flags";
import { MetaMessengerProvider } from "@/lib/sales/meta/meta-messenger-provider";
import { WhatsAppCloudProvider } from "@/lib/sales/meta/whatsapp-cloud-provider";

export type CrmResultado = { error?: string; ok?: string };

const texto = (f: FormData, campo: string, max: number) => String(f.get(campo) ?? "").trim().slice(0, max);
const GENERICO = "No se pudo guardar. Probá de nuevo.";

export async function guardarContacto(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const datos = {
    full_name: texto(form, "full_name", 160),
    phone: texto(form, "phone", 40) || null,
    email: texto(form, "email", 254).toLowerCase() || null,
  };
  if (!datos.full_name) return { error: "Escribí el nombre." };
  if (!datos.phone && !datos.email) return { error: "Agregá un teléfono o un correo." };

  const db = await createClient();
  if (id) {
    const { error } = await db.from("crm_contacts").update(datos).eq("id", id);
    if (error) return { error: GENERICO };
    revalidatePath(`/admin/clientes/${id}`);
    return { ok: "Datos guardados." };
  }
  const { data, error } = await db.from("crm_contacts").insert({ ...datos, source: "manual" }).select("id").single();
  if (error || !data) return { error: GENERICO };
  redirect(`/admin/clientes/${data.id}`);
}

export async function crearOportunidad(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const contacto = texto(form, "contact_id", 40);
  const db = await createClient();
  const { error } = await db
    .from("crm_opportunities")
    .insert({ contact_id: contacto, product_id: texto(form, "product_id", 40) || null });
  if (error) return { error: GENERICO };
  revalidatePath(`/admin/clientes/${contacto}`);
  return { ok: "Oportunidad creada." };
}

export async function cambiarEtapa(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const nueva = texto(form, "stage", 20);
  const motivo = texto(form, "lost_reason", 300);
  const db = await createClient();
  const { data: actual } = await db
    .from("crm_opportunities")
    .select("contact_id, stage, order_id")
    .eq("id", id)
    .maybeSingle<{ contact_id: string; stage: Etapa; order_id: string | null }>();
  if (!actual) return { error: "La oportunidad ya no existe." };
  if (!cambioManualPermitido(actual.stage, nueva, Boolean(actual.order_id))) {
    return { error: "Esa etapa cambia sola con el pedido, el pago o la entrega." };
  }
  if (nueva === "perdida" && !motivo) return { error: "Indicá por qué se perdió." };
  const { error } = await db
    .from("crm_opportunities")
    .update({ stage: nueva, lost_reason: nueva === "perdida" ? motivo : null })
    .eq("id", id)
    .eq("stage", actual.stage)
    .is("order_id", null);
  if (error) return { error: GENERICO };
  revalidatePath(`/admin/clientes/${actual.contact_id}`);
  return { ok: "Etapa actualizada." };
}

export async function agregarActividad(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  const { user } = await requireAdmin();
  const contacto = texto(form, "contact_id", 40);
  const body = texto(form, "body", 2000);
  const fecha = texto(form, "due_date", 10);
  if (!body) return { error: "Escribí la nota o el seguimiento." };
  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "La fecha no es válida." };
  const db = await createClient();
  const { error } = await db.from("crm_activities").insert({
    contact_id: contacto,
    kind: fecha ? "tarea" : "nota",
    body,
    due_at: fecha ? `${fecha}T09:00:00-03:00` : null,
    created_by: user.id,
  });
  if (error) return { error: GENERICO };
  revalidatePath(`/admin/clientes/${contacto}`);
  return { ok: fecha ? "Seguimiento agendado." : "Nota guardada." };
}

export async function completarActividad(form: FormData): Promise<void> {
  await requireAdmin();
  const db = await createClient();
  const { data } = await db
    .from("crm_activities")
    .update({ done_at: new Date().toISOString() })
    .eq("id", texto(form, "id", 40))
    .is("done_at", null)
    .select("contact_id")
    .maybeSingle<{ contact_id: string }>();
  if (data) revalidatePath(`/admin/clientes/${data.contact_id}`);
  revalidatePath("/admin");
}

export async function accionConversacion(form: FormData): Promise<void> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const accion = texto(form, "accion", 20);
  const admin = createAdminClient();
  if (accion === "cerrar") {
    await closeSalesConversation(admin, id);
  } else if (accion === "tomar") {
    await admin.from("sales_conversations").update({ state: "handoff", handoff_requested: true }).eq("id", id);
  } else if (accion === "liberar") {
    await admin
      .from("sales_conversations")
      .update({ state: "interested", handoff_requested: false, fallback_count: 0 })
      .eq("id", id);
  }
  revalidatePath("/admin/bandeja");
}

export async function responderConversacion(_: CrmResultado, form: FormData): Promise<CrmResultado> {
  await requireAdmin();
  const id = texto(form, "id", 40);
  const mensaje = texto(form, "text", 2000);
  if (!mensaje) return { error: "Escribí un mensaje." };

  const admin = createAdminClient();
  const { data: conv } = await admin
    .from("sales_conversations")
    .select("channel, external_user_id")
    .eq("id", id)
    .maybeSingle<{ channel: string; external_user_id: string }>();
  if (!conv) return { error: "La conversación ya no existe." };

  const whatsapp = conv.channel === "whatsapp_business";
  if (!(whatsapp ? isWhatsAppSalesEnabled() : isFacebookSalesEnabled())) {
    return { error: "El envío está apagado hasta que se autorice el canal." };
  }
  const { data: ultimo } = await admin
    .from("sales_messages")
    .select("created_at")
    .eq("conversation_id", id)
    .eq("direction", "inbound")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ created_at: string }>();
  if (!dentroDeVentana(ultimo?.created_at)) {
    return { error: "Pasaron más de 24 horas desde su último mensaje. Escribirle ahora puede tener costo." };
  }

  const envio = await (whatsapp ? new WhatsAppCloudProvider() : new MetaMessengerProvider()).sendText({
    externalUserId: conv.external_user_id,
    text: mensaje,
  });
  if (!envio.ok) return { error: "Meta no aceptó el mensaje. No se envió." };

  await recordOutboundMessage(admin, id, mensaje);
  await admin
    .from("sales_conversations")
    .update({ state: "handoff", handoff_requested: true, last_message_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/admin/bandeja");
  return { ok: "Mensaje enviado." };
}

export async function cambiarRecurso(form: FormData): Promise<void> {
  await requireAdmin();
  await createAdminClient()
    .from("digital_delivery_resources")
    .update({ active: form.get("active") === "1" })
    .eq("id", texto(form, "id", 40));
  revalidatePath("/admin/archivos");
}
