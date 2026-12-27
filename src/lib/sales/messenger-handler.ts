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

      if (!responder || conversation.handoff_requested || conversation.state === "handoff") {
        result.skipped += 1;
        continue;
      }

      const catalogo = await cargarCatalogo(admin, {
        trackingToken: conversation.tracking_token,
        trackingSrc: SALES_CHANNEL_TRACKING_SRC[provider.channel],
      });
      const elegido = inboundKind === "image" ? null : productoNombrado(msg.text, catalogo.productos);
      let intent = inboundKind === "image" ? "COMPROBANTE" as const : bot.classifyIntent(msg.text);
      if (elegido && intent === "FALLBACK") intent = "PRODUCTO";
      const consecutiveFallbacks =
        intent === "FALLBACK" ? conversation.fallback_count + 1 : conversation.fallback_count;
      const ctx = { ...catalogo, elegido, consecutiveFallbacks };
      const handoff = bot.shouldOfferHandoff(intent, consecutiveFallbacks, ctx);
      const replyText = bot.reply(intent, ctx);

      if (elegido) {
        // La consulta queda en el CRM con el producto que pidió.
        await admin.from("crm_opportunities").update({ product_id: elegido.id })
          .eq("conversation_id", conversation.id).is("product_id", null);
      }

      const send = await provider.sendText({
        externalUserId: msg.externalUserId,
        text: replyText,
      });

      if (!send.ok) {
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
