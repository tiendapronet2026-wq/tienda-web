/** Activar canal Facebook/Messenger (webhook + bot). Default: desactivado. */
export function isFacebookSalesEnabled(): boolean {
  return process.env.TIENDAPRO_FACEBOOK_SALES_ENABLED === "1";
}

/** Guardar en el CRM los mensajes recibidos por WhatsApp sin contestar. Default: desactivado. */
export function isWhatsAppReceptionEnabled(): boolean {
  return process.env.TIENDAPRO_WHATSAPP_RECEPCION === "1";
}

/** Responder a mano desde la bandeja, sin encender el asistente automático. Default: desactivado. */
export function isWhatsAppReplyEnabled(): boolean {
  return process.env.TIENDAPRO_WHATSAPP_ENVIO === "1" || isWhatsAppSalesEnabled();
}

/** Activar canal WhatsApp Business Cloud API (webhook + bot). Default: desactivado. */
export function isWhatsAppSalesEnabled(): boolean {
  return process.env.TIENDAPRO_WHATSAPP_SALES_ENABLED === "1";
}
