import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Plan gratuito de Supabase: 1 GB de archivos. */
export const SUPABASE_ARCHIVOS_BYTES = 1024 ** 3;

/** Bytes y cantidad de archivos de un depósito, recorriendo sus carpetas. `null` si no se pudo leer. */
export async function usoDeposito(admin: SupabaseClient, deposito: string, carpeta = ""): Promise<{ bytes: number; archivos: number } | null> {
  const total = { bytes: 0, archivos: 0 };
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(deposito).list(carpeta, { limit: 1000, offset });
    if (error || !data) return null;
    for (const f of data) {
      if (f.id) {
        total.bytes += Number(f.metadata?.size ?? 0);
        total.archivos += 1;
        continue;
      }
      const dentro = await usoDeposito(admin, deposito, carpeta ? `${carpeta}/${f.name}` : f.name);
      if (!dentro) return null;
      total.bytes += dentro.bytes;
      total.archivos += dentro.archivos;
    }
    if (data.length < 1000) return total;
  }
}
