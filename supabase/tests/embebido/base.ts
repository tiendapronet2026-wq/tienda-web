// Base PostgreSQL embebida (PGlite) con todas las migraciones reales, sin instalar nada ni tocar la base publicada.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const ROOT = path.resolve(__dirname, "../../..");
const sql = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

// Imita Supabase en su versión más permisiva: anon y authenticated reciben permisos por defecto en public.
const STUBS = `
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role', true) $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  alter table auth.users add column email text, add column email_confirmed_at timestamptz;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

/** `hasta` permite ver el estado anterior a una migración. */
export async function crearBase({ hasta = "9" }: { hasta?: string } = {}): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(sql("supabase/tests/isolated/00_supabase_roles.sql"));
  await db.exec(STUBS);
  await db.exec(sql("docs/supabase-20260920000000_tiendapro_baseline.sql.reference"));
  for (const file of readdirSync(path.join(ROOT, "supabase/migrations")).sort()) {
    if (file >= hasta) break;
    try {
      await db.exec(sql(`supabase/migrations/${file}`));
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`);
    }
  }
  return db;
}

/** Ejecuta como lo haría la API: con el rol y el usuario de la sesión. */
export async function como<T>(
  db: PGlite,
  rol: "anon" | "authenticated" | "service_role",
  usuario: string | null,
  consulta: string,
  valores: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [usuario ?? ""]);
    await tx.exec(`set local role ${rol}`);
    return (await tx.query<T>(consulta, valores)).rows;
  });
}
