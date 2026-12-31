import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { como, crearBase } from "./base";

const ANA = "11111111-1111-4111-8111-111111111111";
let db: PGlite;
let pedido: string;
let producto: string;

const rpc = (consulta: string, valores: unknown[]) => como<{ r: { ok: boolean; reason: string } }>(db, "service_role", null, consulta, valores);
const pagar = () => rpc("select public.apply_mercadopago_order_payment($1,'ORD1','processed','accredited',100,'ARS') r", [pedido]);
const devolver = (mp = "ORD1") => rpc("select public.apply_mercadopago_order_refund($1,$2,'refunded') r", [pedido, mp]);
const pago = async () => (await db.query<{ status: string }>("select status from public.payments where order_id = $1", [pedido])).rows;

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1, 'ana@example.com')", [ANA]);
  producto = (await db.query<{ id: string }>("select id from public.products limit 1")).rows[0].id;
  pedido = (
    await db.query<{ id: string }>(
      "insert into public.orders (user_id, status, total, currency, mp_order_id) values ($1,'awaiting_payment',100,'ARS','ORD1') returning id",
      [ANA],
    )
  ).rows[0].id;
}, 60_000);

describe("pago y devolución de Mercado Pago", () => {
  it("el pago queda registrado una sola vez", async () => {
    await pagar();
    await pagar();
    expect(await pago()).toEqual([{ status: "approved" }]);
  });

  it("la devolución exige la misma orden, retira el acceso y queda registrada", async () => {
    await db.query(
      "insert into public.digital_entitlements (order_id, product_id, user_id, status) values ($1,$2,$3,'active')",
      [pedido, producto, ANA],
    );
    expect((await devolver("OTRA"))[0].r.ok).toBe(false);
    expect((await devolver())[0].r.reason).toBe("refunded");
    await devolver();
    expect((await db.query("select status from public.digital_entitlements")).rows).toEqual([{ status: "revoked" }]);
    expect((await db.query("select status from public.orders where id = $1", [pedido])).rows).toEqual([{ status: "refunded" }]);
    expect(await pago()).toEqual([{ status: "refunded" }]);
  });

  it("un aviso atrasado no revive el pedido, y un cliente no puede llamar la devolución", async () => {
    await expect(pagar()).rejects.toThrow("pedido_devuelto");
    await expect(
      como(db, "authenticated", ANA, "select public.apply_mercadopago_order_refund($1,'ORD1','x')", [pedido]),
    ).rejects.toThrow("permission denied");
  });
});
