/** Equipo de FARO, la Dirección General. Diego aprobó (31/12) usar los nombres del modelo de ALQUIMIA como propuesta propia de Tienda Pro. */
export const ROLES = ["ventas", "operaciones", "seguridad", "creativo", "estrategia", "redes", "publicidad", "finanzas", "tecnologia", "personas"] as const;
export type Rol = (typeof ROLES)[number];

export type Accion =
  | "datos.leer"
  | "reunion.convocar"
  | "orden.crear"
  | "biblioteca.proponer"
  | "borrador.preparar"
  | "orden.aprobar"
  | "mensaje.enviar"
  | "publicacion.publicar"
  | "campana.activar"
  | "dinero.devolver"
  | "precio.cambiar"
  | "secreto.leer"
  | "permiso.ampliar"
  | "venta.borrar";

type Perfil = {
  nombre: string;
  area: "Comercial" | "Marketing" | "Administración" | "Tecnología";
  especialidad: string;
  personalidad: string;
  indicador: string;
  revisa: string;
  etapa: 1 | 2 | 3;
  acciones: readonly Accion[];
  tema: RegExp;
};

const BASE = ["datos.leer", "orden.crear", "biblioteca.proponer"] as const;

export const EQUIPO: Record<Rol, Perfil> = {
  ventas: {
    nombre: "Lu · Ventas y atención", area: "Comercial", etapa: 1,
    especialidad: "Responder consultas, resolver objeciones y acompañar hasta el pago y el acceso.",
    personalidad: "Empático, breve y resolutivo.", indicador: "Consultas respondidas a tiempo",
    revisa: "Conversaciones abiertas y seguimientos vencidos",
    acciones: [...BASE, "borrador.preparar"], tema: /client|consult|whatsapp|mensaj|venta|atencion|reclamo/,
  },
  operaciones: {
    nombre: "Mati · Operaciones y seguimiento", area: "Administración", etapa: 1,
    especialidad: "Pedidos sin pagar, pagos sin entrega y accesos fallidos.",
    personalidad: "Organizado y preventivo.", indicador: "Pagos con entrega correcta",
    revisa: "Pedidos de los últimos 14 días y entregas pendientes",
    acciones: BASE, tema: /pedido|entrega|acceso|seguimiento|pago|compra/,
  },
  seguridad: {
    nombre: "Carlos · Seguridad digital", area: "Tecnología", etapa: 1,
    especialidad: "Accesos, secretos, derechos de los archivos, cuotas y gasto. Controla también a la Dirección General.",
    personalidad: "Meticuloso e independiente.", indicador: "Riesgos resueltos",
    revisa: "Administradores, derechos de lo que está a la venta y espacio de la base",
    acciones: BASE, tema: /segur|riesgo|derecho|licencia|credencial|acceso|cuota|consumo/,
  },
  creativo: {
    nombre: "Nico · Diseño y producción creativa", area: "Marketing", etapa: 2,
    especialidad: "Portadas, piezas y fichas de producto, con derechos de uso registrados.",
    personalidad: "Creativo y perfeccionista.", indicador: "Fichas completas",
    revisa: "Imágenes de los productos a la venta",
    acciones: [...BASE, "borrador.preparar"], tema: /disen|imagen|portada|pieza|ficha|marca/,
  },
  estrategia: {
    nombre: "Sofi · Estrategia comercial", area: "Comercial", etapa: 2,
    especialidad: "Qué productos ofrecer, a qué precio y con qué propuesta.",
    personalidad: "Investigadora e innovadora.", indicador: "Productos listos para vender",
    revisa: "Inventario digital, derechos y precios pendientes",
    acciones: [...BASE, "borrador.preparar"], tema: /producto|precio|oferta|pack|catalogo|compet|lanzamiento/,
  },
  redes: {
    nombre: "Vale · Redes y posicionamiento", area: "Marketing", etapa: 2,
    especialidad: "Contenidos, posicionamiento en buscadores y reputación.",
    personalidad: "Sociable y analítica.", indicador: "Consultas que llegan sin publicidad",
    revisa: "Descripciones de las fichas y consultas del mes",
    acciones: [...BASE, "borrador.preparar"], tema: /redes|contenido|seo|google|instagram|facebook|reputacion/,
  },
  publicidad: {
    nombre: "Juli · Publicidad y rentabilidad", area: "Marketing", etapa: 3,
    especialidad: "Borradores de campañas de Meta, costo por venta y margen.",
    personalidad: "Analítica y prudente.", indicador: "Ganancia por campaña",
    revisa: "Condiciones para anunciar: producto, entrega y canal de respuesta",
    acciones: [...BASE, "borrador.preparar"], tema: /campan|anuncio|publicidad|ads|lanzamiento|rentab/,
  },
  finanzas: {
    nombre: "Vicky · Finanzas", area: "Administración", etapa: 3,
    especialidad: "Ingresos, comisiones, devoluciones y resultado por producto.",
    personalidad: "Precisa y reservada.", indicador: "Conciliación sin diferencias",
    revisa: "Pagos acreditados y devoluciones de los últimos 30 días",
    acciones: BASE, tema: /finanz|ingreso|cobr|costo|margen|devoluc|factur|precio/,
  },
  tecnologia: {
    nombre: "Tomi · Tecnología e innovación", area: "Tecnología", etapa: 3,
    especialidad: "Mejoras, integraciones y herramientas gratuitas.",
    personalidad: "Curioso y pragmático.", indicador: "Conexiones en funcionamiento",
    revisa: "Conexiones configuradas en el servidor",
    acciones: BASE, tema: /tecnolog|conexion|integracion|error|caida|webhook|servidor|automatiz/,
  },
  personas: {
    nombre: "Caro · Personas y formación", area: "Administración", etapa: 3,
    especialidad: "Procedimientos, cursos y lo que cada profesional todavía tiene que aprender.",
    personalidad: "Paciente y clara.", indicador: "Cursos aprobados completados",
    revisa: "Cursos y procedimientos de la biblioteca",
    acciones: BASE, tema: /formacion|curso|capacit|talento|aprend|procedimiento/,
  },
};

export const esRol = (v: unknown): v is Rol => typeof v === "string" && (ROLES as readonly string[]).includes(v);

export const normalizar = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
