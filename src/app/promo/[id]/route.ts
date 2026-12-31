import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Cuenta el clic y lleva al destino guardado del banner vigente (nunca a uno recibido en la URL). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let destino = "/productos";
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const { data } = await createAdminClient().rpc("register_banner_click", { p_banner: id });
    if (typeof data === "string") destino = data;
  }
  return NextResponse.redirect(new URL(destino, request.url));
}
