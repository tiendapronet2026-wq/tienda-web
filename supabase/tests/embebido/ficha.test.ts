import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const ANA = "00000000-0000-4000-8000-00000000000a";
let db: PGlite;
let admin: string;

const producto = async (slug: string, extra: Record<string, unknown> = {}) => {
  const fila = { name: slug, slug, price: 1000, stock: 0, track_stock: false, ...extra };
  const claves = Object.keys(fila);
  return (
    await db.query<{ id: string }>(
      `insert into public.products (${claves.join(",")}) values (${claves.map((_, i) => `$${i + 1}`).join(",")}) returning id`,
      Object.values(fila),
    )
  ).rows[0].id;
};

beforeAll(async () => {
  db = await crearBase();
  admin = "00000000-0000-4000-8000-0000000000ad";
  await db.query("insert into auth.users (id, email) values ($1, 'ana@example.com'), ($2, 'admin@example.com')", [ANA, admin]);
  await db.query("update public.profiles set role = 'admin' where id = $1", [admin]);
}, 60_000);

describe("ficha de producto", () => {
  it("cobra el precio promocional solo dentro de sus fechas", async () => {
    const vigente = await producto("vigente", { promo_price: 700 });
    const vencida = await producto("vencida", { promo_price: 700, promo_ends_at: "2020-01-01T00:00:00Z" });
    const [{ r }] = await como<{ r: { order_id: string } }>(db, "service_role", null,
      "select public.create_store_order($1, 'clave-promo', $2::jsonb) as r",
      [ANA, JSON.stringify([{ product_id: vigente, quantity: 2 }, { product_id: vencida, quantity: 1 }])]);
    expect((await db.query("select total from public.orders where id = $1", [r.order_id])).rows[0]).toEqual({ total: "2400.00" });
  });

  it("un digital queda tipado y un publicado pausado desde afuera deja de figurar publicado", async () => {
    const id = await producto("dig", { fulfillment_type: "digital", status: "publicado" });
    await db.query("update public.products set is_active = false where id = $1", [id]);
    expect((await db.query("select product_type, status from public.products where id = $1", [id])).rows[0])
      .toEqual({ product_type: "digital", status: "pausado" });
  });

  it("el público no ve banners apagados, imágenes de ocultos ni el circuito", async () => {
    const oculto = await producto("oculto", { catalog_visible: false });
    await db.query("insert into public.product_media (product_id, kind, url, path) values ($1, 'galeria', 'u', 'p')", [oculto]);
    await db.query("insert into public.store_banners (title, active) values ('apagado', false), ('encendido', true)");
    await db.query("insert into public.product_events (product_id, event) values ($1, 'producto_creado')", [oculto]);
    expect(await como(db, "anon", null, "select title from public.store_banners")).toEqual([{ title: "encendido" }]);
    expect(await como(db, "anon", null, "select id from public.product_media")).toEqual([]);
    await expect(como(db, "anon", null, "select id from public.product_events")).rejects.toThrow("permission denied");
    expect(await como(db, "authenticated", ANA, "select id from public.product_events")).toEqual([]);
    await expect(como(db, "authenticated", ANA, "insert into public.store_banners (title) values ('x')")).rejects.toThrow();
    await expect(como(db, "anon", null, "select public.register_banner_click(gen_random_uuid())")).rejects.toThrow("permission denied");
  });

  it("el administrador puede cambiar el precio de un producto sin costos cargados", async () => {
    const id = await producto("precio");
    await como(db, "authenticated", admin, "select public.adopt_product_pricing($1, 1500, 'ficha', 'clave-precio-1')", [id]);
    expect((await db.query("select price from public.products where id = $1", [id])).rows[0]).toEqual({ price: "1500.00" });
  });
});
