import { EQUIPO, ROLES, normalizar, type Rol } from "./equipo";

/** Totales de `office_snapshot()`. Sin nombres, teléfonos ni mensajes. */
export type Foto = {
  medido_en: string;
  sin_responder: number; esperan_persona: number; seguimientos_vencidos: number;
  pagados_sin_entrega: number; pedidos_sin_pagar: number;
  ventas_30d: number; cobrado_30d: number; devueltos_30d: number; consultas_30d: number; mensajes_30d: number;
  digitales_activos: number; activos_sin_archivo: number; activos_sin_derechos: number; activos_sin_imagen: number; activos_sin_descripcion: number;
  inventario_total: number; inventario_sin_derechos: number; inventario_sin_precio: number;
  administradores: number; base_mb: number;
};

export type Conexion = { id: string; nombre: string; estado: "lista" | "falta" | "apagada"; detalle: string; responsable: Rol };

export type Hallazgo = {
  clave: string;
  rol: Rol;
  diagnostico: string;
  evidencia: string;
  accion: string;
  prioridad: "alta" | "media" | "baja";
  riesgo: string;
};

/** Plan gratuito de Supabase: 500 MB de base. */
export const LIMITE_BASE_MB = 500;

export function avisoDeConsumo(usado: number, limite: number): { porcentaje: number; nivel: "normal" | "aviso" | "alto" | "critico" | "freno" } {
  const porcentaje = limite > 0 ? Math.round((usado / limite) * 100) : 100;
  return { porcentaje, nivel: porcentaje >= 95 ? "freno" : porcentaje >= 85 ? "critico" : porcentaje >= 70 ? "alto" : porcentaje >= 50 ? "aviso" : "normal" };
}

const n = (cantidad: number, uno: string, varios: string) => `${cantidad} ${cantidad === 1 ? uno : varios}`;
const ORDEN = { alta: 0, media: 1, baja: 2 } as const;

/** Reglas fijas sobre datos reales. Si no hay dato, no hay hallazgo: nada se inventa ni usa un modelo pago. */
export function revisar(f: Foto, conexiones: Conexion[]): Hallazgo[] {
  const h: Hallazgo[] = [];
  const agregar = (si: boolean, x: Hallazgo) => { if (si) h.push(x); };

  agregar(f.pagados_sin_entrega > 0, {
    clave: "pagados_sin_entrega", rol: "operaciones", prioridad: "alta",
    diagnostico: `${n(f.pagados_sin_entrega, "pago acreditado todavía no tiene", "pagos acreditados todavía no tienen")} su entrega.`,
    evidencia: "Pedidos con pago acreditado hace más de 10 minutos y sin acceso activo",
    accion: "Revisar el archivo de cada pedido y volver a procesar la entrega", riesgo: "El cliente pagó y no recibió",
  });
  agregar(f.activos_sin_derechos > 0, {
    clave: "activos_sin_derechos", rol: "seguridad", prioridad: "alta",
    diagnostico: `${n(f.activos_sin_derechos, "producto a la venta no tiene", "productos a la venta no tienen")} derechos acreditados.`,
    evidencia: "Productos digitales activos sin evidencia en el inventario",
    accion: "Pausar el producto o cargar la evidencia del derecho de venta", riesgo: "Vender material de terceros",
  });
  agregar(f.sin_responder > 0, {
    clave: "sin_responder", rol: "ventas", prioridad: "alta",
    diagnostico: `${n(f.sin_responder, "conversación espera", "conversaciones esperan")} respuesta hace más de una hora.`,
    evidencia: "Último mensaje del cliente sin contestar en la bandeja",
    accion: "Responder desde la bandeja antes de que venza la ventana de 24 horas", riesgo: "Perder la venta",
  });
  agregar(f.activos_sin_archivo > 0, {
    clave: "activos_sin_archivo", rol: "operaciones", prioridad: "alta",
    diagnostico: `${n(f.activos_sin_archivo, "producto a la venta no tiene", "productos a la venta no tienen")} archivo para entregar.`,
    evidencia: "Productos digitales activos sin recurso de entrega",
    accion: "Cargar el archivo de entrega o pausar el producto", riesgo: "Cobrar algo que no se puede entregar",
  });
  const base = avisoDeConsumo(f.base_mb, LIMITE_BASE_MB);
  agregar(base.nivel !== "normal", {
    clave: "consumo_base", rol: "seguridad", prioridad: base.porcentaje >= 85 ? "alta" : "media",
    diagnostico: `La base usa ${base.porcentaje} % del plan gratuito.`,
    evidencia: `${f.base_mb} MB de ${LIMITE_BASE_MB} MB`,
    accion: "Identificar las tablas más grandes y preparar un archivo de lo antiguo", riesgo: "La base queda en solo lectura al llegar al límite",
  });
  agregar(f.seguimientos_vencidos > 0, {
    clave: "seguimientos_vencidos", rol: "ventas", prioridad: "media",
    diagnostico: `${n(f.seguimientos_vencidos, "seguimiento está vencido", "seguimientos están vencidos")}.`,
    evidencia: "Tareas del CRM con fecha pasada y sin cerrar",
    accion: "Completar o reprogramar cada seguimiento vencido", riesgo: "Olvidar a un interesado",
  });
  agregar(f.pedidos_sin_pagar > 0, {
    clave: "pedidos_sin_pagar", rol: "operaciones", prioridad: "media",
    diagnostico: `${n(f.pedidos_sin_pagar, "pedido quedó", "pedidos quedaron")} sin pagar.`,
    evidencia: "Pedidos creados hace más de un día y menos de 14, sin pago",
    accion: "Preparar un recordatorio para cada pedido y pedir aprobación antes de enviarlo", riesgo: "Venta abandonada",
  });
  agregar(f.administradores > 3, {
    clave: "administradores", rol: "seguridad", prioridad: "media",
    diagnostico: `Hay ${f.administradores} cuentas con permiso de administrador.`,
    evidencia: "Perfiles con rol administrador",
    accion: "Confirmar que cada administrador siga necesitando ese permiso", riesgo: "Accesos de más",
  });
  agregar(f.inventario_sin_derechos > 0, {
    clave: "inventario_sin_derechos", rol: "estrategia", prioridad: "media",
    diagnostico: `${n(f.inventario_sin_derechos, "material del inventario no se puede", "materiales del inventario no se pueden")} vender todavía.`,
    evidencia: `${f.inventario_sin_derechos} de ${f.inventario_total} sin derecho de venta acreditado`,
    accion: "Reunir la licencia de cada material o reemplazarlo por contenido propio", riesgo: "Catálogo sin productos propios",
  });
  agregar(f.inventario_sin_precio > 0, {
    clave: "inventario_sin_precio", rol: "estrategia", prioridad: "media",
    diagnostico: `${n(f.inventario_sin_precio, "material con derechos no tiene", "materiales con derechos no tienen")} precio.`,
    evidencia: "Inventario con derechos acreditados y precio vacío",
    accion: "Proponer un precio para cada material y pedir la aprobación de Diego", riesgo: "Producto listo que no se publica",
  });
  agregar(f.digitales_activos === 0, {
    clave: "sin_productos", rol: "publicidad", prioridad: "media",
    diagnostico: "No hay productos digitales a la venta, así que no conviene anunciar.",
    evidencia: "0 productos digitales activos",
    accion: "Esperar el primer producto con derechos, precio y entrega probada antes de preparar campañas", riesgo: "Pagar visitas que no pueden comprar",
  });
  agregar(f.activos_sin_imagen > 0, {
    clave: "activos_sin_imagen", rol: "creativo", prioridad: "media",
    diagnostico: `${n(f.activos_sin_imagen, "producto a la venta no tiene", "productos a la venta no tienen")} imagen.`,
    evidencia: "Productos digitales activos sin portada",
    accion: "Preparar una portada original para cada producto", riesgo: "Menos confianza al comprar",
  });
  agregar(f.activos_sin_descripcion > 0, {
    clave: "activos_sin_descripcion", rol: "redes", prioridad: "baja",
    diagnostico: `${n(f.activos_sin_descripcion, "ficha tiene", "fichas tienen")} una descripción muy corta.`,
    evidencia: "Productos digitales activos con menos de 40 letras de descripción",
    accion: "Escribir una descripción que diga qué incluye y para quién es", riesgo: "Google y los clientes entienden poco",
  });
  agregar(f.devueltos_30d > 0, {
    clave: "devueltos_30d", rol: "finanzas", prioridad: "media",
    diagnostico: `Hubo ${n(f.devueltos_30d, "devolución", "devoluciones")} en 30 días.`,
    evidencia: "Pedidos con estado devuelto",
    accion: "Registrar el motivo de cada devolución y comprobar que el acceso quedó revocado", riesgo: "Repetir la causa",
  });
  for (const c of conexiones.filter((x) => x.estado === "falta")) {
    h.push({
      clave: `conexion_${c.id}`, rol: c.responsable, prioridad: "media",
      diagnostico: `${c.nombre} no está conectado.`, evidencia: c.detalle,
      accion: `Completar la conexión de ${c.nombre} desde el servidor`, riesgo: "La función queda sin uso",
    });
  }
  return h.sort((a, b) => ORDEN[a.prioridad] - ORDEN[b.prioridad]);
}

export type Estado = "esperando_aprobacion" | "trabajando" | "con_novedades" | "en_formacion" | "disponible" | "desconocido";
export const ESTADO_NOMBRE: Record<Estado, string> = {
  esperando_aprobacion: "Espera tu aprobación",
  trabajando: "Trabajando",
  con_novedades: "Con novedades",
  en_formacion: "En formación",
  disponible: "Disponible",
  desconocido: "Sin datos",
};

export type OrdenBreve = { rol: string | null; estado: string };

/** El estado sale solo de datos guardados. */
export function estadoDe(rol: Rol, d: { hayDatos: boolean; hallazgos: Hallazgo[]; ordenes: OrdenBreve[]; formacionPendiente: number }): Estado {
  if (!d.hayDatos) return "desconocido";
  const mias = d.ordenes.filter((o) => o.rol === rol);
  if (mias.some((o) => o.estado === "pending_approval")) return "esperando_aprobacion";
  if (mias.some((o) => ["approved", "dispatched", "running"].includes(o.estado))) return "trabajando";
  if (d.hallazgos.some((x) => x.rol === rol)) return "con_novedades";
  return d.formacionPendiente > 0 ? "en_formacion" : "disponible";
}

export type Aporte = { rol: Rol; hallazgos: Hallazgo[]; revisado: string };
export const MAX_REUNIONES_POR_TEMA = 2;
export const claveDeTema = (tema: string) => normalizar(tema).slice(0, 120);

export function convocar(texto: string): Rol[] {
  const t = normalizar(texto);
  const elegidos = ROLES.filter((r) => EQUIPO[r].tema.test(t));
  return (elegidos.length >= 2 ? elegidos : [...new Set<Rol>([...elegidos, "ventas", "operaciones", "estrategia"])]).slice(0, 6);
}

/** Una sola ronda: cada profesional aporta una vez y la reunión siempre cierra con una conclusión. */
export function reunir(participantes: Rol[], hallazgos: Hallazgo[]): { aportes: Aporte[]; estado: "concluida" | "sin_resultado"; conclusion: string } {
  const aportes = [...new Set(participantes)].map((rol) => ({
    rol, revisado: EQUIPO[rol].revisa, hallazgos: hallazgos.filter((h) => h.rol === rol).slice(0, 3),
  }));
  const todos = aportes.flatMap((a) => a.hallazgos).sort((a, b) => ORDEN[a.prioridad] - ORDEN[b.prioridad]);
  if (!todos.length) return { aportes, estado: "sin_resultado", conclusion: "Nadie encontró algo para resolver con los datos actuales." };
  return {
    aportes, estado: "concluida",
    conclusion: `Primero: ${todos[0].accion.charAt(0).toLowerCase()}${todos[0].accion.slice(1)}. En total, ${n(todos.length, "acción propuesta", "acciones propuestas")}.`,
  };
}
