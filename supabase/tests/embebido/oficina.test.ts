import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const DUENO = "00000000-0000-4000-8000-0000000000b1";
const OPERADOR = "00000000-0000-4000-8000-0000000000b2";
const CLIENTE = "00000000-0000-4000-8000-0000000000b3";
const JEFE = "00000000-0000-4000-8000-0000000000b4";
let db: PGlite;
let piloto: string;
let pack: string;

const uno = async <T>(q: string, v: unknown[] = []) => (await db.query<T>(q, v)).rows[0];
const web = <T>(quien: string, q: string, v: unknown[] = []) => como<T>(db, "authenticated", quien, q, v);
const pedido = (producto: string, clave: string, nota: string | null = null) =>
  como<{ r: { order_id: string } }>(db, "service_role", null, "select public.create_store_order($1, $2, $3::jsonb, null, $4, null) as r",
    [CLIENTE, clave, JSON.stringify([{ product_id: producto, quantity: 1 }]), nota]);

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1,'d@example.com'),($2,'o@example.com'),($3,'c@example.com'),($4,'j@example.com')", [DUENO, OPERADOR, CLIENTE, JEFE]);
  await db.query("insert into public.control_operators (user_id, role) values ($1,'owner'),($2,'operator')", [DUENO, OPERADOR]);
  await db.query("update public.profiles set role = 'admin' where id = $1", [JEFE]);
  piloto = (await uno<{ id: string }>("select id from public.products where sku = 'TEST-DIGITAL-1000'")).id;
  pack = (await uno<{ id: string }>("select id from public.products where slug = 'pack-150-cursos-digitales-bonos'")).id;
}, 60_000);

describe("derechos de los productos digitales", () => {
  it("el piloto original se vende; el pack sin derechos no, aunque alguien lo active", async () => {
    await db.query("update public.products set is_active = true where id = $1", [pack]);
    expect((await pedido(piloto, "oficina-clave-1"))[0].r.order_id).toBeTruthy();
    await expect(pedido(pack, "oficina-clave-2")).rejects.toThrow("derechos_no_acreditados");
    await expect(db.query("insert into public.digital_delivery_resources (product_id, external_resource_id) values ($1, 'x')", [pack])).rejects.toThrow("derechos_no_acreditados");
    expect((await pedido(pack, "oficina-clave-3", "[DIGITAL_TEST] prueba"))[0].r.order_id).toBeTruthy();
  });

  it("el patrimonio guarda el historial y solo lo lee un administrador", async () => {
    await web(JEFE, "insert into public.digital_inventory (sku, title) values ('DOC-1', 'Manual')");
    await web(JEFE, "update public.digital_inventory set collection = 'documentacion' where sku = 'DOC-1'");
    const q = "select previous ->> 'collection' as antes from public.digital_inventory_history";
    expect(await web(JEFE, q)).toEqual([{ antes: "comercial" }]);
    expect(await web(CLIENTE, q)).toEqual([]);
    await expect(web(JEFE, "delete from public.digital_inventory_history")).rejects.toThrow("permission denied");
    await expect(web(JEFE, "update public.digital_inventory set collection = 'publico' where sku = 'DOC-1'")).rejects.toThrow("check");
    await db.query("delete from public.digital_inventory where sku = 'DOC-1'");
  });

  it("acreditar exige evidencia y solo lo hace un administrador", async () => {
    await web(JEFE, "insert into public.digital_inventory (sku, title, product_id) values ('PACK-150', 'Pack', $1)", [pack]);
    await expect(web(JEFE, "update public.digital_inventory set rights_status = 'acreditado' where sku = 'PACK-150'")).rejects.toThrow("digital_inventory_evidencia");
    expect(await web(CLIENTE, "select sku from public.digital_inventory")).toEqual([]);
    expect(await web(CLIENTE, "update public.digital_inventory set price_ars = 1 returning sku")).toEqual([]);
    await expect(como(db, "anon", null, "select 1 from public.digital_inventory")).rejects.toThrow("permission denied");
    await web(JEFE, "update public.digital_inventory set rights_status = 'acreditado', rights_evidence = 'Licencia de prueba 123' where sku = 'PACK-150'");
    expect((await pedido(pack, "oficina-clave-4"))[0].r.order_id).toBeTruthy();
    await web(JEFE, "update public.digital_inventory set rights_status = 'rechazado' where sku = 'PACK-150'");
    await expect(pedido(pack, "oficina-clave-5")).rejects.toThrow("derechos_no_acreditados");
  });
});

describe("oficina digital", () => {
  it("la foto da totales reales y solo a quien opera", async () => {
    const [{ f }] = await web<{ f: Record<string, number> }>(OPERADOR, "select public.office_snapshot() f");
    expect(f).toMatchObject({ activos_sin_derechos: 1, inventario_total: 2, administradores: 1, ventas_30d: 0, pagados_sin_entrega: 0 });
    const [{ r }] = await pedido(piloto, "oficina-clave-6");
    await como(db, "service_role", null, "select public.apply_mercadopago_order_payment($1, 'MPOFI', 'processed', 'accredited', 1000, 'ARS')", [r.order_id]);
    await db.exec("alter table public.orders disable trigger user");
    await db.query("update public.orders set mp_fulfilled_at = now() - interval '1 hour' where id = $1", [r.order_id]);
    await db.exec("alter table public.orders enable trigger user");
    expect((await web<{ f: unknown }>(OPERADOR, "select public.office_snapshot() f"))[0].f).toMatchObject({ ventas_30d: 1, cobrado_30d: 1000, pagados_sin_entrega: 1 });
    for (const quien of [CLIENTE, JEFE]) expect(await web(quien, "select public.office_snapshot() f")).toEqual([{ f: null }]);
    await expect(como(db, "anon", null, "select public.office_snapshot()")).rejects.toThrow("permission denied");
  });

  it("un operador propone; solo la cuenta propietaria aprueba", async () => {
    const alta = "insert into public.office_library (kind, role, title, created_by, status) values ('procedimiento', 'ventas', $1, auth.uid(), $2)";
    await web(OPERADOR, alta, ["Saludo inicial", "propuesto"]);
    await expect(web(OPERADOR, alta, ["Autoaprobado", "aprobado"])).rejects.toThrow("row-level security");
    expect(await web(OPERADOR, "update public.office_library set status = 'aprobado' where title = 'Saludo inicial' returning id")).toEqual([]);
    expect(await web(DUENO, "update public.office_library set status = 'aprobado' where title = 'Saludo inicial' returning status")).toEqual([{ status: "aprobado" }]);
    expect(await web(CLIENTE, "select id from public.office_library")).toEqual([]);
    await expect(web(DUENO, "delete from public.office_library")).rejects.toThrow("permission denied");
  });

  it("la formación se cumple con evidencia y las reuniones no se reescriben", async () => {
    await expect(web(DUENO, "update public.office_library set completed_at = now() where title = 'OWASP Top 10'")).rejects.toThrow("office_library_formacion");
    await web(OPERADOR, "insert into public.office_meetings (topic, topic_key, objective, participants, conclusion, status, created_by) values ('Tema de prueba', 'tema de prueba', 'Objetivo de prueba', '{ventas,finanzas}', 'Nada', 'sin_resultado', auth.uid())");
    await expect(web(OPERADOR, "update public.office_meetings set conclusion = 'otra'")).rejects.toThrow("permission denied");
    expect(await web(CLIENTE, "select id from public.office_meetings")).toEqual([]);
  });
});
