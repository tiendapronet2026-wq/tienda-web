import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const DUENO = "00000000-0000-4000-8000-0000000000c1";
const CLIENTE = "00000000-0000-4000-8000-0000000000c2";
let db: PGlite;
let piloto: string;

const filas = async <T>(q: string, v: unknown[] = []) => (await db.query<T>(q, v)).rows;
const correr = async () => (await como<{ r: { creadas: number; resueltas: number; fallidas: number } }>(db, "service_role", null, "select public.office_run() r"))[0].r;

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1,'d@example.com'),($2,'c@example.com')", [DUENO, CLIENTE]);
  await db.query("insert into public.control_operators (user_id, role) values ($1,'owner')", [DUENO]);
  piloto = (await filas<{ id: string }>("select id from public.products where sku = 'TEST-DIGITAL-1000'"))[0].id;
}, 60_000);

describe("jornadas de los profesionales", () => {
  it("trabaja once tareas por producto y no las repite si nada cambió", async () => {
    const primera = await correr();
    expect(primera.fallidas).toBe(0);
    const mias = await filas<{ kind: string; status: string; summary: string; tool: string }>(
      "select kind, status, summary, tool from public.office_work where product_id = $1", [piloto]);
    expect(mias).toHaveLength(11);
    expect(mias.every((x) => x.status !== "pendiente" && x.summary && x.tool)).toBe(true);
    expect(mias.find((x) => x.kind === "mercado")?.status).toBe("sin_herramienta");
    expect(await correr()).toMatchObject({ creadas: 0, resueltas: 0 });
    await db.query("update public.products set price = 1500 where id = $1", [piloto]);
    expect((await correr()).creadas).toBe(11);
  });

  it("toma los avisos de la ficha y los marca", async () => {
    await db.exec(`create table if not exists public.product_events (id uuid primary key default gen_random_uuid(),
      product_id uuid not null, event text, detail jsonb, created_at timestamptz default now(), processed_at timestamptz)`);
    await db.query("insert into public.product_events (product_id, event) values ($1, 'producto_creado')", [piloto]);
    await correr();
    expect(await filas("select 1 from public.product_events where processed_at is null")).toEqual([]);
  });

  it("un cliente no la ve ni la ejecuta", async () => {
    expect(await como(db, "authenticated", CLIENTE, "select id from public.office_work")).toEqual([]);
    await expect(como(db, "authenticated", CLIENTE, "select public.office_run('manual')")).rejects.toThrow("sin_permiso");
    await expect(como(db, "anon", null, "select public.office_run()")).rejects.toThrow("permission denied");
    await expect(como(db, "authenticated", DUENO, "select public.office_do(gen_random_uuid())")).rejects.toThrow("permission denied");
    expect((await como(db, "authenticated", DUENO, "select id from public.office_work")).length).toBeGreaterThan(0);
  });
});

describe("integridad de los archivos", () => {
  it("comprueba lo que está en el depósito y declara lo que no puede abrir", async () => {
    const id = (await filas<{ id: string }>("insert into public.products (name, slug, price, fulfillment_type) values ('Archivo propio', 'archivo-propio', 100, 'digital') returning id"))[0].id;
    await db.query("insert into public.digital_inventory (sku, title, product_id, rights_status, rights_evidence, size_bytes) values ('INT-1', 'Archivo', $1, 'propio', 'Material propio de prueba', 10)", [id]);
    await db.query("insert into public.digital_delivery_resources (product_id, provider, external_resource_id) values ($1, 'supabase_storage', 'propio.zip')", [id]);
    await db.query("insert into storage.objects (bucket_id, name, metadata) values ('entregas', 'propio.zip', '{\"size\":10}')");
    await correr();
    const de = async (p: string) => (await filas<{ status: string }>("select status from public.office_work where kind = 'integridad' and product_id = $1 order by created_at desc limit 1", [p]))[0].status;
    expect(await de(id)).toBe("hecho");
    const drive = (await filas<{ id: string }>("insert into public.products (name, slug, price, fulfillment_type) values ('En Drive', 'en-drive', 100, 'digital') returning id"))[0].id;
    await db.query("insert into public.digital_inventory (sku, title, product_id, rights_status, rights_evidence) values ('INT-2', 'Drive', $1, 'propio', 'Material propio de prueba')", [drive]);
    await db.query("insert into public.digital_delivery_resources (product_id, external_resource_id) values ($1, 'abc')", [drive]);
    await correr();
    expect(await de(drive)).toBe("sin_herramienta");
  });
});
