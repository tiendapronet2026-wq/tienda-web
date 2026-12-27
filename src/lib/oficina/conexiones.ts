import "server-only";
import { isFacebookSalesEnabled, isWhatsAppReceptionEnabled, isWhatsAppSalesEnabled } from "@/lib/sales/flags";
import type { Conexion } from "./revision";

const hay = (...nombres: string[]) => nombres.every((v) => Boolean(process.env[v]?.trim()));

/** Informa solo si la configuración existe. Nunca devuelve un valor. */
export function leerConexiones(): Conexion[] {
  const canal = (completo: boolean, encendido: boolean): Pick<Conexion, "estado" | "detalle"> =>
    !completo ? { estado: "falta", detalle: "Faltan datos de configuración en el servidor" }
      : encendido ? { estado: "lista", detalle: "Configurado y encendido" }
        : { estado: "apagada", detalle: "Configurado, apagado hasta que se autorice" };
  return [
    { id: "base", nombre: "Base de datos", responsable: "tecnologia", ...canal(hay("NEXT_PUBLIC_SUPABASE_URL") && (hay("SUPABASE_SECRET_KEY") || hay("SUPABASE_SERVICE_ROLE_KEY")), true) },
    { id: "mercadopago", nombre: "Mercado Pago", responsable: "finanzas", ...canal(hay("MERCADOPAGO_CLIENT_ID", "MERCADOPAGO_WEBHOOK_SECRET"), process.env.TIENDAPRO_MP_ORDERS_CHECKOUT_ENABLED === "1") },
    { id: "whatsapp", nombre: "WhatsApp Business", responsable: "ventas", ...canal(hay("WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_VERIFY_TOKEN", "META_APP_SECRET"), isWhatsAppSalesEnabled() || isWhatsAppReceptionEnabled()) },
    { id: "facebook", nombre: "Facebook Messenger", responsable: "redes", ...canal(hay("META_MESSENGER_VERIFY_TOKEN", "META_APP_SECRET"), isFacebookSalesEnabled()) },
    // Todavía no hay lectura de correo: se muestra apagado para no pedir una conexión que nadie usa.
    { id: "correo", nombre: "Correo de Tienda Pro", responsable: "operaciones", estado: "apagada", detalle: "Sin casilla autorizada. Cuando exista, será de solo lectura" },
  ];
}
