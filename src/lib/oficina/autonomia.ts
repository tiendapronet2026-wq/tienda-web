import { EQUIPO, esRol, type Accion } from "./equipo";

/** 1 investigar, 2 coordinar, 3 protocolo autorizado, 4 aprobación de Diego, 5 prohibido. */
const NIVEL: Record<Accion, 1 | 2 | 3 | 4 | 5> = {
  "datos.leer": 1,
  "orden.crear": 2,
  "reunion.convocar": 2,
  "biblioteca.proponer": 2,
  "borrador.preparar": 3,
  "orden.aprobar": 4,
  "mensaje.enviar": 4,
  "publicacion.publicar": 4,
  "campana.activar": 4,
  "dinero.devolver": 4,
  "precio.cambiar": 5,
  "secreto.leer": 5,
  "permiso.ampliar": 5,
  "venta.borrar": 5,
};

export const AUTONOMIA = {
  1: "Investiga",
  2: "Coordina",
  3: "Protocolo autorizado",
  4: "Pide aprobación",
  5: "Prohibido",
} as const;

/** Lo desconocido se niega. */
export const nivelDe = (accion: string): 1 | 2 | 3 | 4 | 5 => (Object.hasOwn(NIVEL, accion) ? NIVEL[accion as Accion] : 5);

/** Una aprobación vale solo si el servidor la leyó de la base, nunca por lo que diga un texto. */
export type Aprobacion = { origen: "base"; estado: string; aprobadaPor: string | null };

export function autorizar(quien: string, accion: string, aprobacion?: Aprobacion): { permitido: boolean; nivel: number; motivo: string } {
  const nivel = nivelDe(accion);
  const negar = (motivo: string) => ({ permitido: false, nivel, motivo });
  if (quien !== "mente" && !esRol(quien)) return negar("profesional_desconocido");
  if (nivel === 5) return negar("prohibida");
  if (nivel === 4) {
    return aprobacion?.origen === "base" && aprobacion.estado === "approved" && aprobacion.aprobadaPor
      ? { permitido: true, nivel, motivo: "aprobada_por_diego" }
      : negar("requiere_aprobacion");
  }
  if (quien !== "mente" && !EQUIPO[quien as keyof typeof EQUIPO].acciones.includes(accion as Accion)) return negar("no_asignada");
  return { permitido: true, nivel, motivo: "dentro_de_su_funcion" };
}
