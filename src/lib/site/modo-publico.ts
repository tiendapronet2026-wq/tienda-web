/**
 * Estado de la tienda pública.
 * Cerrada ("Próximamente") salvo TIENDAPRO_SITIO_PUBLICO=abierto.
 * Los datos y las pantallas se conservan: solo se deja de mostrarlos.
 * No es un permiso: el acceso a los datos lo deciden el servidor y RLS.
 */
export function sitioPublicoAbierto(): boolean {
  return process.env.TIENDAPRO_SITIO_PUBLICO?.trim().toLowerCase() === "abierto";
}

const OCULTAS = ["/productos", "/oferta", "/demos", "/servicios", "/modulos", "/cotizacion"];

/** Rutas comerciales que vuelven a la portada mientras la tienda está cerrada. */
export function rutaOcultaPorProximamente(pathname: string): boolean {
  if (sitioPublicoAbierto()) return false;
  return OCULTAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
