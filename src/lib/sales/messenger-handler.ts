import type { SupabaseClient } from "@supabase/supabase-js";
import type { MetaIncomingTextMessage } from "@/lib/sales/meta/parse-events";
import type { WhatsAppIncomingMessage } from "@/lib/sales/meta/parse-whatsapp-events";
import type { SalesMessagingProvider } from "@/lib/sales/providers/types";
import { RuleBasedResponder } from "@/lib/sales/rule-based-responder";
import { SALES_CHANNEL_TRACKING_SRC } from "@/lib/sales/channels";
import { cargarCatalogo, productoNombrado } from "@/lib/sales/catalogo";
import {
  findOrCreateConversation,
  recordInboundMessage,
  recordOutboundMessage,
  updateConversationAfterReply,
} from "@/lib/sales/conversation-repository";
import { estadoDeSuPedido } from "@/lib/sales/estado-pedido";
import { redactarComoLu, type MensajeChat, type Redactor } from "@/lib/sales/lu";
import { registrarEnCrm } from "@/lib/sales/registro-crm";

export type MessengerHandlerResult = {
  processed: number;
  skipped: number;
  duplicates: number;
  errors: number;
};

export async function handleIncomingMessengerMessages(
  admin: SupabaseClient,
  provider: SalesMessagingProvider,
  messages: (MetaIncomingTextMessage | WhatsAppIncomingMessage)[],
  bot = new RuleBasedResponder(),
  /** false = solo guardar lo recibido en el CRM, sin contestar. */
  responder = true,
  /** IA para redactar como Lu. Sin ella contestan las reglas. */
  redactar?: Redactor,
): Promise<MessengerHandlerResult> {
  const result: MessengerHandlerResult = {
    processed: 0,
    skipped: 0,
    duplicates: 0,
    errors: 0,
  };

  for (const msg of messages) {
    if (msg.isEcho) {
      result.skipped += 1;
      continue;
    }

    try {
      const conversation = await findOrCreateConversation(
        admin,
        provider.channel,
        msg.externalUserId,
        "contactName" in msg ? msg.contactName : undefined,
      );

      const inboundKind =
        "kind" in msg && msg.kind === "image" ? ("image" as const) : ("text" as const);

      const inbound = await recordInboundMessage(
        admin,
        conversation.id,
        msg.providerMessageId,
        msg.text,
        inboundKind,
      );
      if (inbound === "duplicate") {
        result.duplicates += 1;
        continue;
      }

      const esTexto = !("kind" in msg) || msg.kind === "text" || !msg.kind;
      if (!responder || conversation.handoff_requested || conversation.state === "handoff") {
        if (esTexto) await registrarEnCrm(admin, conversation.id, msg.text, null);
        result.skipped += 1;
        continue;
      }

      const catalogo = await cargarCatalogo(admin, {
        trackingToken: conversation.tracking_token,
        trackingSrc: SALES_CHANNEL_TRACKING_SRC[provider.channel],
      });
      const elegido = esTexto ? productoNombrado(msg.text, catalogo.productos) : null;
      let intent = inboundKind === "image" ? "COMPROBANTE" as const : bot.classifyIntent(msg.text);
      if (elegido && intent === "FALLBACK") intent = "PRODUCTO";
      const consecutiveFallbacks =
        intent === "FALLBACK" ? conversation.fallback_count + 1 : conversation.fallback_count;
      const ctx = { ...catalogo, elegido, consecutiveFallbacks };

      // El estado de un pedido sale de la base, nunca de la IA ni de una frase fija.
      const estado = intent === "PEDIDO" || intent === "YA_PAGUE"
        ? await estadoDeSuPedido(admin, SALES_CHANNEL_TRACKING_SRC[provider.channel], conversation.tracking_token)
        : null;
      const handoff = !estado && bot.shouldOfferHandoff(intent, consecutiveFallbacks, ctx);
      let replyText = estado ?? bot.reply(intent, ctx);
      if (!esTexto && inboundKind !== "image") {
        replyText = "Por ahora solo puedo leer mensajes de texto. ¿Me lo escribís?";
      } else if (redactar && !estado && !handoff && intent !== "COMPROBANTE" && intent !== "YA_PAGUE") {
        replyText = (await redactarComoLu(redactar, catalogo, await historial(admin, conversation.id))) ?? replyText;
      }

      if (esTexto) await registrarEnCrm(admin, conversation.id, msg.text, elegido);

      const send = await provider.sendText({
        externalUserId: msg.externalUserId,
        text: replyText,
      });

      if (!send.ok) {
        // Que no quede en silencio: la conversación pasa a "Espera respuesta" en la bandeja.
        await admin.from("sales_conversations").update({ handoff_requested: true }).eq("id", conversation.id);
        result.errors += 1;
        continue;
      }

      await recordOutboundMessage(admin, conversation.id, replyText);
      await updateConversationAfterReply(admin, conversation.id, intent, { handoff });
      result.processed += 1;
    } catch {
      result.errors += 1;
    }
  }

  return result;
}

async function historial(admin: SupabaseClient, conversationId: string): Promise<MensajeChat[]> {
  const { data } = await admin
    .from("sales_messages")
    .select("direction, text")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(12);
  return ((data ?? []) as { direction: string; text: string }[])
    .reverse()
    .map((m) => ({ role: m.direction === "inbound" ? "user" : "assistant", content: m.text.slice(0, 1000) }));
}
