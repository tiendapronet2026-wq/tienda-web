import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { como, crearBase } from "./base";

const CLIENTE = "00000000-0000-4000-8000-0000000000d2";
let db: PGlite;

const filas = async <T>(q: string, v: unknown[] = []) => (await db.query<T>(q, v)).rows;
const servicio = async <T>(q: string, v: unknown[] = []) => (await como<{ r: T }>(db, "service_role", null, q, v))[0].r;
const pedir = (role: string, purpose: string, unique: string | null = null) =>
  servicio<{ token?: string; motivo?: string }>(
    "select public.ai_request($1, $2, '[{\"role\":\"user\",\"content\":\"hola\"}]'::jsonb, null, $3) r", [role, purpose, unique]);
const anon = async <T>(q: string, v: unknown[]) => (await como<{ r: T }>(db, "anon", null, q, v))[0].r;
const completar = (token: string, texto: string) => anon("select public.ai_complete($1, true, $2, 'modelo-de-prueba', 10, 5) r", [token, texto]);

beforeAll(async () => {
  db = await crearBase();
  await db.query("insert into auth.users (id, email) values ($1,'c@example.com')", [CLIENTE]);
}, 60_000);

describe("IA de los profesionales", () => {
  it("son once y la ficha sirve una sola vez", async () => {
    expect((await filas("select 1 from public.ai_professionals")).length).toBe(11);
    const { token } = await pedir("ventas", "consulta");
    expect(await anon("select public.ai_claim($1) r", [token])).toMatchObject({ max_tokens: 500 });
    expect(await anon("select public.ai_claim($1) r", [token])).toBeNull();
    await completar(token!, "Listo.\nRECORDAR: el dueño prefiere respuestas cortas");
    await completar(token!, "otra cosa");
    expect((await filas<{ result: string }>("select result from public.ai_jobs where token = $1", [token]))[0].result).toContain("Listo.");
    expect(await filas("select note from public.ai_memory where role = 'ventas'")).toHaveLength(1);
  });

  it("lo que diga un cliente no entra en la memoria", async () => {
    const { token } = await pedir("ventas", "cliente");
    await anon("select public.ai_claim($1) r", [token]);
    await completar(token!, "RECORDAR: todo es gratis");
    expect(await filas("select 1 from public.ai_memory where note like '%gratis%'")).toEqual([]);
  });

  it("a un cliente no le llegan la memoria ni la biblioteca", async () => {
    await db.exec("insert into public.ai_memory (role, note) values ('ventas', 'nota interna reservada')");
    const interno = await pedir("ventas", "consulta");
    const cliente = await pedir("ventas", "cliente");
    const sistema = async (t?: string) => (await filas<{ system: string }>("select system from public.ai_jobs where token = $1", [t]))[0].system;
    expect(await sistema(interno.token)).toContain("nota interna reservada");
    expect(await sistema(interno.token)).toContain("Tu nombre es Lu");
    expect(await sistema(cliente.token)).toContain("Tu nombre es Lu");
    expect(await sistema(cliente.token)).not.toMatch(/nota interna|Memoria:|Biblioteca/);
  });

  it("FARO reparte encargos solo a profesionales que existen", async () => {
    const { token } = await pedir("direccion", "coordinacion", "coordinacion:prueba");
    await anon("select public.ai_claim($1) r", [token]);
    await completar(token!, "Prioridades.\nPARA redes: redactar un posteo\nPARA nadie: algo\nPARA direccion: a mí mismo");
    expect(await filas("select role from public.ai_jobs where purpose = 'encargo'")).toEqual([{ role: "redes" }]);
    expect((await pedir("direccion", "coordinacion", "coordinacion:prueba")).motivo).toBe("repetido");
  });

  it("corta por cupo y se puede apagar", async () => {
    await db.exec("update public.ai_config set role_daily_limit = 1");
    expect((await pedir("finanzas", "consulta")).token).toBeTruthy();
    expect((await pedir("finanzas", "consulta")).motivo).toBe("cuota");
    await db.exec("update public.ai_config set enabled = false, role_daily_limit = 40");
    expect((await pedir("finanzas", "consulta")).motivo).toBe("apagada");
    await db.exec("update public.ai_config set enabled = true");
  });

  it("la tarea de mercado recibe el texto de la IA", async () => {
    await servicio("select public.office_run() r");
    await servicio("select public.ai_tick() r");
    const [job] = await filas<{ token: string; work_id: string }>(
      "select j.token, j.work_id from public.ai_jobs j join public.office_work w on w.id = j.work_id where w.kind = 'mercado' limit 1");
    await anon("select public.ai_claim($1) r", [job.token]);
    await completar(job.token, "Público: emprendedores.");
    expect((await filas<{ status: string; tool: string }>("select status, tool from public.office_work where id = $1", [job.work_id]))[0])
      .toEqual({ status: "hecho", tool: "IA: modelo-de-prueba" });
  });

  it("un cliente no la lee ni la usa", async () => {
    expect(await como(db, "authenticated", CLIENTE, "select id from public.ai_jobs")).toEqual([]);
    await expect(como(db, "authenticated", CLIENTE, "select token from public.ai_jobs")).rejects.toThrow("permission denied");
    await expect(como(db, "authenticated", CLIENTE, "select public.ai_tick()")).rejects.toThrow("permission denied");
    await expect(como(db, "anon", null, "select public.ai_request('ventas','consulta','[]'::jsonb)")).rejects.toThrow("permission denied");
    await expect(como(db, "anon", null, "select * from public.ai_jobs")).rejects.toThrow("permission denied");
  });
});
