import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const ANA = "00000000-0000-4000-8000-00000000000a";
const BETO = "00000000-0000-4000-8000-00000000000b";
const CREAR = "select public.create_store_order($1, $2, $3::jsonb, null, null, $4) as r";
const PAGAR = "select public.apply_mercadopago_order_payment($1, 'MP1', $2, $3, $4, 'ARS') as r";
const ENTREGAR = "select public.grant_digital_entitlements_for_paid_order($1) as r";

type Fila = { r: { order_id: string; created: boolean; ok: boolean; reason: string } };
let db: PGlite;
let taza: string;
let piloto: string;

const items = (...pares: [string, number][]) =>
  JSON.stringify(pares.map(([product_id, quantity]) => ({ product_id, quantity })));
const crear = async (usuario: string, clave: string, lineas: string, carrito: string[] | null = null) =>
  (await como<Fila>(db, "service_role", null, CREAR, [usuario, clave, lineas, carrito]))[0].r;
const contar = async (tabla: string) =>
  Number((await db.query<{ n: string }>(`select count(*) n from public.${tabla}`)).rows[0].n);

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1, 'ana@example.com'), ($2, 'beto@example.com')", [ANA, BETO]);
  taza = (
    await db.query<{ id: string }>(
      "insert into public.products (name, slug, price, stock, track_stock, is_active) values ('Taza', 'taza-prueba', 250.50, 3, true, true) returning id",
    )
  ).rows[0].id;
  piloto = (await db.query<{ id: string }>("select id from public.products where sku = 'TEST-DIGITAL-1000'")).rows[0].id;
}, 60_000);

describe("crear pedido", () => {
  it("usa el precio de la base, descuenta stock y vacía solo el carrito propio", async () => {
    const carrito = async (usuario: string) =>
      (
        await db.query<{ id: string }>(
          "insert into public.cart_items (session_id, product_id, quantity, user_id) values ($1, $2, 1, $3) returning id",
          [`sesion-${usuario}`, taza, usuario],
        )
      ).rows[0].id;
    const [propio, ajeno] = [await carrito(ANA), await carrito(BETO)];

    const { order_id, created } = await crear(ANA, "clave-0001", items([taza, 1], [taza, 1]), [propio, ajeno]);
    expect(created).toBe(true);
    const pedido = (await db.query("select total, status, user_id from public.orders where id = $1", [order_id])).rows[0];
    expect(pedido).toMatchObject({ total: "501.00", status: "pending", user_id: ANA });
    expect((await db.query("select stock from public.products where id = $1", [taza])).rows[0]).toEqual({ stock: 1 });
    expect((await db.query("select id from public.cart_items")).rows).toEqual([{ id: ajeno }]);
  });

  it("repetir la misma clave devuelve el mismo pedido y no descuenta de nuevo", async () => {
    const antes = await contar("orders");
    expect((await crear(ANA, "clave-0001", items([taza, 1]))).created).toBe(false);
    expect(await contar("orders")).toBe(antes);
    await expect(crear(BETO, "clave-0001", items([taza, 1]))).rejects.toThrow("checkout_invalido");
  });

  it("si falla una línea no queda nada a medias", async () => {
    const antes = [await contar("orders"), await contar("order_items")];
    await expect(crear(ANA, "clave-0002", items([piloto, 1], [taza, 50]))).rejects.toThrow("stock_insuficiente");
    await expect(crear(ANA, "clave-0003", items([taza, 0]))).rejects.toThrow("cantidad_invalida");
    await expect(crear(ANA, "clave-0004", items([ANA, 1]))).rejects.toThrow("producto_no_disponible");
    await expect(crear(ANA, "clave-0005", "[]")).rejects.toThrow("carrito_vacio");
    expect([await contar("orders"), await contar("order_items")]).toEqual(antes);
  });
});

describe("pago y entrega", () => {
  it("entrega solo después de un pago acreditado por el importe exacto, una única vez", async () => {
    const { order_id } = await crear(ANA, "clave-pago-1", items([piloto, 1]));
    const servidor = async (q: string, v: unknown[]) => (await como<Fila>(db, "service_role", null, q, v))[0].r;

    expect((await servidor(ENTREGAR, [order_id])).ok).toBe(false);
    expect((await servidor(PAGAR, [order_id, "processing", "in_process", 1000])).reason).toBe("not_accredited");
    expect((await servidor(PAGAR, [order_id, "processed", "accredited", 1])).reason).toBe("amount_mismatch");
    expect(await contar("digital_entitlements")).toBe(0);

    expect((await servidor(PAGAR, [order_id, "processed", "accredited", 1000])).reason).toBe("paid");
    expect((await servidor(PAGAR, [order_id, "processed", "accredited", 1000])).reason).toBe("already_paid");
    expect((await servidor(ENTREGAR, [order_id])).ok).toBe(true);
    expect((await servidor(ENTREGAR, [order_id])).ok).toBe(true);
    expect(await contar("digital_entitlements")).toBe(1);

    const ver = (usuario: string) => como(db, "authenticated", usuario, "select id from public.digital_entitlements");
    expect(await ver(ANA)).toHaveLength(1);
    expect(await ver(BETO)).toHaveLength(0);
  });
});

describe("lo que un cliente no puede hacer", () => {
  it.each(["anon", "authenticated"] as const)("%s no puede crear pedidos, pagarlos ni entregarse accesos", async (rol) => {
    const usuario = rol === "anon" ? null : ANA;
    const pedido = (await db.query<{ id: string }>("select id from public.orders limit 1")).rows[0].id;
    for (const [q, v] of [
      [CREAR, [ANA, "clave-robo-1", items([taza, 1]), null]],
      [PAGAR, [pedido, "processed", "accredited", 501]],
      [ENTREGAR, [pedido]],
      ["insert into public.orders (user_id) values ($1)", [ANA]],
      ["select public.merge_anonymous_cart('x', $1)", [ANA]],
    ] as [string, unknown[]][]) {
      await expect(como(db, rol, usuario, q, v), q).rejects.toThrow(/permission denied/);
    }
  });

  it("no ve el piloto ni pedidos ajenos", async () => {
    const publicos = await como<{ sku: string | null }>(db, "anon", null, "select sku from public.products");
    expect(publicos.some((p) => p.sku === null)).toBe(true);
    expect(publicos.some((p) => p.sku === "TEST-DIGITAL-1000")).toBe(false);
    expect(await como(db, "authenticated", BETO, "select id from public.orders")).toHaveLength(0);
  });

  it("un cambio directo sobre un pedido propio no lo marca como pagado", async () => {
    await como(db, "authenticated", ANA, "update public.orders set status = 'paid' where status = 'pending'").catch(() => {});
    const { rows } = await db.query("select status from public.orders where checkout_idempotency_key = 'clave-0001'");
    expect(rows[0]).toEqual({ status: "pending" });
  });
});

it("la migración cierra un acceso que antes estaba abierto por los permisos por defecto", async () => {
  const previa = await crearBase({ hasta: "20261227010000" });
  await previa.query("insert into auth.users (id) values ($1)", [ANA]);
  const id = (await previa.query<{ id: string }>("insert into public.orders (user_id, total) values ($1, 10) returning id", [ANA])).rows[0].id;
  const [fila] = await como<Fila>(previa, "authenticated", ANA, PAGAR, [id, "processed", "accredited", 10]);
  expect(fila.r.reason).toBe("paid");
}, 60_000);

it("solo el servidor puede escribir la credencial de una conexión", async () => {
  const db = await crearBase();
  const firma = "public.store_integration_connection_credential(uuid, text, smallint)";
  for (const [rol, puede] of [["anon", false], ["authenticated", false], ["service_role", true]] as const) {
    const [{ ok }] = (await db.query<{ ok: boolean }>("select has_function_privilege($1, $2, 'execute') as ok", [rol, firma])).rows;
    expect([rol, ok]).toEqual([rol, puede]);
  }
});

it("el servidor puede leer la conexión de cobro y el público no", async () => {
  const db = await crearBase();
  for (const tabla of ["public.integration_connections", "public.integration_connection_credentials"]) {
    for (const [rol, puede] of [["service_role", true], ["anon", false]] as const) {
      const [{ ok }] = (await db.query<{ ok: boolean }>("select has_table_privilege($1, $2, 'select') as ok", [rol, tabla])).rows;
      expect([tabla, rol, ok]).toEqual([tabla, rol, puede]);
    }
  }
});
