import type { SalesBotIntent, SalesBotResponder, SalesBotResponderContext } from "./bot-responder";

/** El saludo va último: "hola, ¿cuánto sale?" es una consulta de precio. */
const RULES: { intent: SalesBotIntent; patterns: RegExp[] }[] = [
  { intent: "YA_PAGUE", patterns: [/ya\s+pagu[eé]/i, /pago\s+hecho/i, /transfer[ií]/i] },
  { intent: "HUMANO", patterns: [/persona\b/i, /humano/i, /asesor/i] },
  { intent: "SOPORTE", patterns: [/problema/i, /no\s+funciona/i, /error/i, /reclamo/i, /ayuda/i] },
  { intent: "PEDIDO", patterns: [/\bmi\s+(pedido|compra)\b/i, /estado\s+(de|del)\b/i] },
  { intent: "COMPRAR", patterns: [/\bcomprar\b/i, /lo\s+quiero/i, /pasame\s+el\s+link/i, /enlace/i] },
  { intent: "PAGO", patterns: [/c[oó]mo\s+(se\s+)?pag/i, /mercado\s*pago/i, /medios?\s+de\s+pago/i] },
  { intent: "ENTREGA", patterns: [/c[oó]mo\s+(lo\s+)?recib/i, /entrega/i, /acceso/i, /descarga/i] },
  { intent: "PRECIO", patterns: [/cu[aá]nto\s+(sale|cuesta|vale|est[aá])/i, /precio/i, /valor/i] },
  { intent: "CATALOGO", patterns: [/cat[aá]logo/i, /categor[ií]as?/i, /qu[eé]\s+(tienen|venden|ofrecen|hay)/i, /productos?/i, /cursos?/i, /packs?/i, /info/i] },
  { intent: "SALUDO", patterns: [/^hola\b/i, /^buen[oa]s?\b/i, /^hey\b/i, /^qu[eé] tal/i] },
];

const PERSONA = "Dejé tu consulta registrada. Una persona de Tienda Pro te responde por acá.";

export class RuleBasedResponder implements SalesBotResponder {
  classifyIntent(text: string): SalesBotIntent {
    const t = text.trim();
    return RULES.find((r) => r.patterns.some((p) => p.test(t)))?.intent ?? "FALLBACK";
  }

  shouldOfferHandoff(intent: SalesBotIntent, consecutiveFallbacks: number, ctx: SalesBotResponderContext): boolean {
    if (intent === "HUMANO" || intent === "SOPORTE") return true;
    // Quiere comprar y todavía no hay enlace para darle: lo sigue una persona.
    if ((intent === "COMPRAR" || intent === "PAGO") && !this.elegido(ctx)?.url && ctx.productos.length < 2) return true;
    return consecutiveFallbacks >= 2;
  }

  reply(intent: SalesBotIntent, ctx: SalesBotResponderContext): string {
    if (intent === "COMPROBANTE") {
      return "Recibimos la imagen. El acceso no se activa con una captura: el pago tiene que figurar acreditado en Mercado Pago.";
    }
    if (intent === "YA_PAGUE") {
      return "Cuando Mercado Pago confirme el pago, tu acceso se habilita en Mis compras, con la misma cuenta que usaste para comprar.";
    }
    if (this.shouldOfferHandoff(intent, ctx.consecutiveFallbacks, ctx)) return PERSONA;
    if (intent === "PEDIDO") {
      return "No encuentro un pedido hecho desde esta conversación. Si compraste en la web, lo ves en Mis compras; si algo no aparece, escribí \"persona\".";
    }
    if (intent === "ENTREGA") {
      return "La entrega es digital: cuando Mercado Pago confirma el pago, descargás tus archivos desde Mis compras.";
    }

    const elegido = this.elegido(ctx);
    if (elegido && intent !== "SALUDO" && intent !== "CATALOGO") {
      const base = `${elegido.name}: ${elegido.priceFormatted}.`;
      return elegido.url ? `${base} Lo comprás acá: ${elegido.url}` : `${base} Si lo querés, escribí "comprar" y te lo coordinamos.`;
    }

    const saludo = intent === "SALUDO" ? "¡Hola! Gracias por escribir a Tienda Pro. " : "";
    if (ctx.productos.length) {
      const lista = ctx.productos.slice(0, 8).map((p) => `• ${p.name}: ${p.priceFormatted}`).join("\n");
      return `${saludo}Esto tenemos disponible:\n${lista}\nDecime el nombre del que te interesa.`;
    }
    const temas = ctx.categorias.length ? ` Trabajamos estos temas: ${ctx.categorias.join(", ")}.` : "";
    return `${saludo}Estamos preparando el catálogo.${temas} Contanos qué buscás y queda registrado.`;
  }

  private elegido(ctx: SalesBotResponderContext) {
    return ctx.elegido ?? (ctx.productos.length === 1 ? ctx.productos[0] : null);
  }
}
