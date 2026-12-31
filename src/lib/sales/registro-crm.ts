import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProductoOfrecible } from "@/lib/sales/catalogo";

const CORREO = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/i;

/** Lo que la persona dice en el chat queda en su ficha sin carga manual. Nunca frena la respuesta. */
export async function registrarEnCrm(
  admin: SupabaseClient,
  conversationId: string,
  texto: string,
  elegido: ProductoOfrecible | null,
): Promise<void> {
  const correo = texto.match(CORREO)?.[0].toLowerCase().slice(0, 254);
  if (!correo && !elegido) return;
  try {
    const { data } = await admin.from("sales_conversations").select("contact_id").eq("id", conversationId).limit(1);
    const contacto = (data?.[0] as { contact_id: string | null } | undefined)?.contact_id;
    if (!contacto) return;
    // Solo completa un correo vacío: un mensaje no pisa un dato ya cargado.
    if (correo) await admin.from("crm_contacts").update({ email: correo }).eq("id", contacto).is("email", null);
    if (!elegido) return;
    await admin.from("crm_opportunities").update({ product_id: elegido.id })
      .eq("conversation_id", conversationId).is("product_id", null);
    const body = `Consultó por ${elegido.name}`.slice(0, 2000);
    const { data: previas } = await admin.from("crm_activities").select("id").eq("contact_id", contacto).eq("body", body).limit(1);
    if (!previas?.length) await admin.from("crm_activities").insert({ contact_id: contacto, kind: "nota", body });
  } catch {
    console.warn("crm_registro_failed");
  }
}
