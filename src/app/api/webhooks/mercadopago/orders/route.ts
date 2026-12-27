import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMercadoPagoWebhookSecret } from "@/lib/integrations/mercadopago/webhook-secret";
import { verifyMercadoPagoWebhookSignature } from "@/lib/integrations/mercadopago/webhook-signature";
import { isFinalWebhookOutcome, syncMercadoPagoOrderAndFulfill } from "@/lib/integrations/mercadopago/order-fulfillment";

export async function POST(request: Request) {
  const url = new URL(request.url);
  const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("data_id");
  const type = url.searchParams.get("type") ?? "";

  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id");

  // Sin data.id la firma no cubriría qué pedido se notifica.
  if (!xRequestId || !dataId) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  let secret: string;
  try {
    secret = getMercadoPagoWebhookSecret();
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const valid = verifyMercadoPagoWebhookSignature({
    xSignature,
    xRequestId,
    dataId,
    secret,
  });
  if (!valid) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const notificationType = String(body.type ?? type ?? "");
  if (notificationType && notificationType !== "order") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  // El id firmado es el de la URL. El del cuerpo solo se acepta si es el mismo, para conservar mayúsculas.
  const bodyId = String((body.data as { id?: unknown } | null | undefined)?.id ?? "");
  const mpOrderId = bodyId.toLowerCase() === dataId.toLowerCase() ? bodyId : dataId;

  const admin = createAdminClient();
  const { error: inboxErr } = await admin.from("mercadopago_webhook_events").insert({
    x_request_id: xRequestId,
    mp_order_id: mpOrderId,
    notification_type: notificationType || "order",
    action: typeof body.action === "string" ? body.action : null,
    outcome: "received",
  });

  if (inboxErr) {
    if (inboxErr.code !== "23505") {
      return NextResponse.json({ ok: false }, { status: 500 });
    }
    // Un reintento solo se descarta si el aviso anterior terminó bien: si falló, hay que volver a procesarlo.
    const { data: previous } = await admin
      .from("mercadopago_webhook_events")
      .select("outcome")
      .eq("x_request_id", xRequestId)
      .maybeSingle<{ outcome: string | null }>();
    if (previous && isFinalWebhookOutcome(previous.outcome)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
  }

  try {
    const result = await syncMercadoPagoOrderAndFulfill(mpOrderId, admin);
    await admin
      .from("mercadopago_webhook_events")
      .update({ outcome: result.reason, processed_at: new Date().toISOString() })
      .eq("x_request_id", xRequestId);
    // 500 hace que Mercado Pago reintente cuando la falla es nuestra y transitoria.
    const status = result.ok || isFinalWebhookOutcome(result.reason) ? 200 : 500;
    return NextResponse.json({ ok: result.ok, reason: result.reason }, { status });
  } catch {
    await admin
      .from("mercadopago_webhook_events")
      .update({ outcome: "processing_error", processed_at: new Date().toISOString() })
      .eq("x_request_id", xRequestId);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
