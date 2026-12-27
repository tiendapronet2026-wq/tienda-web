import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const ANA = "00000000-0000-4000-8000-0000000000a1";
const JEFE = "00000000-0000-4000-8000-0000000000a2";
let db: PGlite;
let piloto: string;
let conversacion: { id: string; tracking_token: string };

const uno = async <T>(q: string, v: unknown[] = []) => (await db.query<T>(q, v)).rows[0];
const servidor = (q: string, v: unknown[]) => como(db, "service_role", null, q, v);
const escribir = (mid: string, texto: string) =>
  servidor("insert into public.sales_messages (conversation_id, direction, provider_message_id, text) values ($1, 'inbound', $2, $3)", [conversacion.id, mid, texto]);

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1, 'ana@example.com'), ($2, 'jefe@example.com')", [ANA, JEFE]);
  await db.query("update public.profiles set role = 'admin' where id = $1", [JEFE]);
  piloto = (await uno<{ id: string }>("select id from public.products where sku = 'TEST-DIGITAL-1000'")).id;
}, 60_000);

describe("circuito comercial", () => {
  it("una consulta de WhatsApp crea cliente y oportunidad", async () => {
    await servidor("insert into public.sales_conversations (channel, external_user_id, contact_name) values ('whatsapp_business', '5491100000001', 'Ana')", []);
    conversacion = await uno("select id, tracking_token from public.sales_conversations");
    expect(await uno("select c.full_name, c.phone, o.stage from public.crm_opportunities o join public.crm_contacts c on c.id = o.contact_id")).toEqual({
      full_name: "Ana", phone: "+5491100000001", stage: "consulta",
    });
    await servidor("update public.sales_conversations set state = 'checkout_sent' where id = $1", [conversacion.id]);
    expect(await uno("select stage from public.crm_opportunities")).toEqual({ stage: "interesado" });
  });

  it("pedido, pago y entrega avanzan la misma oportunidad y dejan un seguimiento", async () => {
    const etapa = async () => (await db.query("select stage, product_id from public.crm_opportunities")).rows;
    const [{ r }] = await como<{ r: { order_id: string } }>(db, "service_role", null,
      "select public.create_store_order($1, 'crm-clave-1', $2::jsonb, null, $3, null) as r",
      [ANA, JSON.stringify([{ product_id: piloto, quantity: 1 }]), `[SALES_ATTRIBUTION] whatsapp_business:${conversacion.tracking_token}`]);
    expect(await etapa()).toEqual([{ stage: "pedido", product_id: piloto }]);
    await servidor("select public.apply_mercadopago_order_payment($1, 'MPCRM', 'processed', 'accredited', 1000, 'ARS')", [r.order_id]);
    expect((await etapa())[0]).toMatchObject({ stage: "pagado" });
    for (let i = 0; i < 2; i++) await servidor("select public.grant_digital_entitlements_for_paid_order($1)", [r.order_id]);
    expect(await etapa()).toEqual([{ stage: "entregado", product_id: piloto }]);
    expect((await db.query("select kind from public.crm_activities")).rows).toEqual([{ kind: "posventa" }]);
    expect(await uno("select c.profile_id from public.crm_opportunities o join public.crm_contacts c on c.id = o.contact_id")).toEqual({ profile_id: ANA });
  });

  it("si vuelve a escribir se reabre y nace otra oportunidad", async () => {
    await servidor("update public.sales_conversations set state = 'closed' where id = $1", [conversacion.id]);
    await escribir("m1", "Hola de nuevo");
    await escribir("m2", "¿Están?");
    expect(await uno("select state from public.sales_conversations")).toEqual({ state: "new" });
    expect((await db.query("select stage from public.crm_opportunities order by created_at")).rows).toEqual([{ stage: "entregado" }, { stage: "consulta" }]);
  });

  it("los pedidos de prueba interna no ensucian el CRM", async () => {
    const antes = await uno("select count(*) n from public.crm_opportunities");
    await db.query("insert into public.orders (user_id, notes) values ($1, '[DIGITAL_TEST]')", [ANA]);
    expect(await uno("select count(*) n from public.crm_opportunities")).toEqual(antes);
  });

  it("un error del CRM no frena el pedido", async () => {
    await db.exec("alter table public.crm_opportunities rename to crm_roto");
    try {
      const [{ r }] = await como<{ r: { created: boolean } }>(db, "service_role", null,
        "select public.create_store_order($1, 'crm-clave-2', $2::jsonb, null, null, null) as r", [ANA, JSON.stringify([{ product_id: piloto, quantity: 1 }])]);
      expect(r.created).toBe(true);
    } finally {
      await db.exec("alter table public.crm_roto rename to crm_opportunities");
    }
  });
});

describe("permisos", () => {
  it("solo administración ve y modifica el CRM", async () => {
    for (const tabla of ["crm_contacts", "crm_opportunities", "crm_activities"]) {
      expect(await como(db, "authenticated", ANA, `select id from public.${tabla}`), tabla).toEqual([]);
      expect((await como(db, "authenticated", JEFE, `select id from public.${tabla}`)).length, tabla).toBeGreaterThan(0);
      await expect(como(db, "anon", null, `select id from public.${tabla}`), tabla).rejects.toThrow("permission denied");
    }
    await expect(como(db, "authenticated", ANA, "insert into public.crm_contacts (full_name) values ('x')")).rejects.toThrow("row-level security");
    await expect(como(db, "authenticated", JEFE, "delete from public.crm_activities")).rejects.toThrow("permission denied");
    await expect(como(db, "authenticated", ANA, "select public.crm_sync_order($1)", [ANA])).rejects.toThrow("permission denied");
  });

  it("los indicadores salen de datos reales y solo para administración", async () => {
    const pedir = async (u: string) => (await como<{ s: Record<string, unknown> | null }>(db, "authenticated", u, "select public.crm_summary() s"))[0].s;
    expect(await pedir(ANA)).toBeNull();
    expect(await pedir(JEFE)).toMatchObject({ ventas_mes: 1, cobrado_mes: 1000, pagados_sin_entrega: 0, etapas: { entregado: 1, consulta: 1 } });
  });
});
