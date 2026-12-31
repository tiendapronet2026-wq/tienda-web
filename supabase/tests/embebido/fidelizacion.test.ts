import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const ANA = "00000000-0000-4000-8000-00000000000a";
const BETO = "00000000-0000-4000-8000-00000000000b";
let db: PGlite;
let prod: string;

const pedido = async (usuario: string, clave: string) => {
  const [{ r }] = await como<{ r: { order_id: string } }>(db, "service_role", null,
    "select public.create_store_order($1, $2, $3::jsonb) as r",
    [usuario, clave, JSON.stringify([{ product_id: prod, quantity: 1 }])]);
  return r.order_id;
};
const estado = (id: string, s: string) => db.query("update public.orders set status = $2 where id = $1", [id, s]);
const cupon = async (origen: string) =>
  (await db.query<{ code: string; used_order_id: string | null; voided_at: string | null; dias: number }>(
    "select code, used_order_id, voided_at, round(extract(epoch from expires_at - now()) / 86400)::int as dias from public.crm_coupons where source_order_id = $1", [origen])).rows[0];
const aplicar = (pedidoId: string, usuario: string, codigo: string) =>
  como(db, "service_role", null, "select public.apply_loyalty_coupon($1, $2, $3)", [pedidoId, usuario, codigo]);
const totales = async (id: string) =>
  (await db.query("select discount, total from public.orders where id = $1", [id])).rows[0];

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'ana@example.com', now()), ($2, 'beto@example.com', now())", [ANA, BETO]);
  prod = (await db.query<{ id: string }>("insert into public.products (name, slug, price, stock, track_stock) values ('Kit', 'kit', 1000, 0, false) returning id")).rows[0].id;
}, 60_000);

describe("fidelización", () => {
  it("la compra pagada genera un 10 % de 30 días que sirve una sola vez y solo a quien compró", async () => {
    const primero = await pedido(ANA, "clave-fid-1");
    expect(await cupon(primero)).toBeUndefined();
    await estado(primero, "paid");
    await estado(primero, "delivered");
    const c = await cupon(primero);
    expect(c.dias).toBe(30);

    await expect(aplicar(primero, ANA, c.code)).rejects.toThrow("cupon_invalido");
    const ajeno = await pedido(BETO, "clave-fid-2");
    await expect(aplicar(ajeno, BETO, c.code)).rejects.toThrow("cupon_invalido");

    const segundo = await pedido(ANA, "clave-fid-3");
    await aplicar(segundo, ANA, c.code.toLowerCase());
    expect(await totales(segundo)).toEqual({ discount: "100.00", total: "900.00" });
    await expect(aplicar(segundo, ANA, c.code)).rejects.toThrow("cupon_invalido");
    const tercero = await pedido(ANA, "clave-fid-4");
    await expect(aplicar(tercero, ANA, c.code)).rejects.toThrow("cupon_invalido");

    // Si el pedido que lo usó se cancela, el cupón vuelve a estar disponible.
    await estado(segundo, "cancelled");
    expect((await cupon(primero)).used_order_id).toBeNull();
    await db.query("update public.crm_coupons set expires_at = now() - interval '1 minute' where source_order_id = $1", [primero]);
    await expect(aplicar(tercero, ANA, c.code)).rejects.toThrow("cupon_invalido");
  });

  it("devolver la compra anula el cupón y las pruebas no generan ninguno", async () => {
    const id = await pedido(BETO, "clave-fid-5");
    await estado(id, "paid");
    await estado(id, "refunded");
    expect((await cupon(id)).voided_at).not.toBeNull();
    const prueba = await pedido(BETO, "clave-fid-6");
    await db.query("update public.orders set notes = '[DIGITAL_TEST]' where id = $1", [prueba]);
    await estado(prueba, "paid");
    expect(await cupon(prueba)).toBeUndefined();
  });

  it("une la ficha de WhatsApp con la cuenta que tiene el mismo correo confirmado", async () => {
    const [{ id: chat }] = (await db.query<{ id: string }>(
      "insert into public.crm_contacts (full_name, phone, email, source) values ('Ana WA', '+5492610000000', 'ANA@example.com', 'whatsapp_business') returning id")).rows;
    const id = await pedido(ANA, "clave-fid-7");
    await estado(id, "paid");
    const fichas = (await db.query("select phone from public.crm_contacts where profile_id = $1", [ANA])).rows;
    expect(fichas).toEqual([{ phone: "+5492610000000" }]);
    expect((await db.query("select phone, email from public.crm_contacts where id = $1", [chat])).rows[0]).toEqual({ phone: null, email: null });
  });

  it("el público no puede leer ni aplicar cupones", async () => {
    await expect(como(db, "anon", null, "select code from public.crm_coupons")).rejects.toThrow("permission denied");
    expect(await como(db, "authenticated", ANA, "select code from public.crm_coupons")).toEqual([]);
    await expect(como(db, "authenticated", ANA, "select public.apply_loyalty_coupon(gen_random_uuid(), $1, 'x')", [ANA])).rejects.toThrow("permission denied");
  });
});
