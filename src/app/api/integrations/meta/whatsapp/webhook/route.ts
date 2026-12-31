import { NextResponse } from "next/server";
import { pedirIA } from "@/lib/ia";
import { createAdminClient } from "@/lib/supabase/admin";
import { isWhatsAppReceptionEnabled, isWhatsAppSalesEnabled } from "@/lib/sales/flags";
import { handleIncomingMessengerMessages } from "@/lib/sales/messenger-handler";
import { WhatsAppCloudProvider } from "@/lib/sales/meta/whatsapp-cloud-provider";

const provider = new WhatsAppCloudProvider();

export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = provider.verifyWebhook({
    mode: url.searchParams.get("hub.mode"),
    token: url.searchParams.get("hub.verify_token"),
    challenge: url.searchParams.get("hub.challenge"),
  });

  if (!result.ok) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  return new NextResponse(result.challenge, { status: 200 });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!provider.verifyPostSignature(rawBody, signature)) {
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
  }

  const responder = isWhatsAppSalesEnabled();
  if (!responder && !isWhatsAppReceptionEnabled()) {
    return NextResponse.json({ ok: true, skipped: "sales_disabled" });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const { messages, ignored } = provider.parseIncomingEvents(payload);
  if (!messages.length) {
    return NextResponse.json({ ok: true, processed: 0, ignored });
  }

  const admin = createAdminClient();
  const result = await handleIncomingMessengerMessages(admin, provider, messages, undefined, responder,
    (p) => pedirIA({ ...p, proposito: "cliente" }));

  return NextResponse.json({ ok: true, ...result, ignored });
}
