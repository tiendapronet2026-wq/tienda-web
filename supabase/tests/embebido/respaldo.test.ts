import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { como, crearBase } from "./base";

const CLIENTE = "00000000-0000-4000-8000-0000000000c1";
let db: PGlite;

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1, 'c@example.com')", [CLIENTE]);
  await db.query("insert into public.digital_inventory (sku, title, collection) values ('CURSO-1', 'Guía interna', 'formacion')");
  await db.query("insert into public.crm_contacts (full_name, phone) values ('Ana', '+54 9 261 000-0000')");
}, 60_000);

describe("respaldo y recuperación", () => {
  it("una base nueva queda igual a la original después de restaurar", async () => {
    const { datos } = (await db.query<{ datos: { tablas: Record<string, unknown[]> } }>("select public.respaldo_datos() as datos")).rows[0];
    expect(Object.keys(datos.tablas)).not.toContain("integration_connection_credentials");
    const nueva = await crearBase();
    await nueva.query("select public.respaldo_restaurar($1::jsonb, 'RESTAURAR')", [JSON.stringify(datos)]);
    const { datos: vuelta } = (await nueva.query<{ datos: typeof datos }>("select public.respaldo_datos() as datos")).rows[0];
    const ordenar = (t: Record<string, unknown[]>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v.map((f) => JSON.stringify(f)).sort()]));
    expect(ordenar(vuelta.tablas)).toEqual(ordenar(datos.tablas));
  }, 60_000);

  it("la comprobación sobre los datos reales no encuentra diferencias", async () => {
    const r = (await db.query<{ distintas: string }>("select * from public.respaldo_comprobar()")).rows;
    expect(r.length).toBeGreaterThan(20);
    expect(r.filter((f) => Number(f.distintas) !== 0)).toEqual([]);
  });

  it("nadie puede pedir ni restaurar el respaldo desde la API", async () => {
    for (const [rol, quien] of [["anon", null], ["authenticated", CLIENTE]] as const) {
      await expect(como(db, rol, quien, "select public.respaldo_datos()")).rejects.toThrow("permission denied");
      await expect(como(db, rol, quien, "select * from public.respaldo_acceso")).rejects.toThrow("permission denied");
    }
    await expect(como(db, "service_role", null, "select public.respaldo_restaurar('{}'::jsonb, 'RESTAURAR')")).rejects.toThrow("permission denied");
    await expect(db.query("select public.respaldo_restaurar('{}'::jsonb, 'si')")).rejects.toThrow("falta_confirmacion");
  });
});
