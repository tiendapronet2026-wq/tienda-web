import { NextResponse } from "next/server";
import { clavePublicaIA } from "@/lib/ia/firma";

export const dynamic = "force-dynamic";

/** Clave pública (no es secreta) con la que el Worker de IA comprueba que el pedido es de la tienda. */
export function GET() {
  const clave = clavePublicaIA();
  return clave ? NextResponse.json({ clave }) : NextResponse.json({ error: "sin configurar" }, { status: 503 });
}
