import type { SupabaseClient } from "@supabase/supabase-js";

export type Cupon = { code: string; percent: number; expires_at: string };

/** Cupón sin usar y vigente del cliente con cuenta. El servidor decide; nunca se lee desde el navegador. */
export async function cuponVigente(admin: SupabaseClient, userId: string): Promise<Cupon | null> {
  const { data } = await admin
    .from("crm_coupons")
    .select("code, percent, expires_at, crm_contacts!inner(profile_id)")
    .eq("crm_contacts.profile_id", userId)
    .is("used_order_id", null)
    .is("voided_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("expires_at")
    .limit(1);
  return (data?.[0] as Cupon | undefined) ?? null;
}

export const venceElDia = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit" });
