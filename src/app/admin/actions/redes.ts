"use server";

import { requireAdmin } from "@/lib/auth/session";
import { comprobarRedes, ErrorRedes, publicar, type Publicacion } from "@/lib/social/meta";

const mensaje = (e: unknown) => (e instanceof ErrorRedes ? e.message : "No se pudo hablar con Meta.");

export async function adminComprobarRedes() {
  await requireAdmin();
  try {
    return { data: await comprobarRedes() };
  } catch (e) {
    return { error: mensaje(e) };
  }
}

export async function adminPublicarEnRedes(input: { destino: string; texto: string; imagenUrl: string; programarPara: string }) {
  await requireAdmin();
  if (input.destino !== "facebook" && input.destino !== "instagram") return { error: "Destino no válido." };
  const pedido: Publicacion = {
    destino: input.destino,
    texto: input.texto,
    imagenUrl: input.imagenUrl,
    programarPara: input.programarPara ? new Date(input.programarPara) : undefined,
  };
  try {
    return { data: await publicar(pedido) };
  } catch (e) {
    return { error: mensaje(e) };
  }
}
