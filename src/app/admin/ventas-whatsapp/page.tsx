import { redirect } from "next/navigation";

/** Unificada en la bandeja; la dirección anterior sigue funcionando. */
export default function Page() {
  redirect("/admin/bandeja?canal=whatsapp_business");
}
