"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { prepararSubida, registrarSubida, type Destino } from "@/app/admin/actions/ficha";
import { createClient } from "@/lib/supabase/client";

async function huella(f: File) {
  const d = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Sube uno o varios archivos desde la computadora, directo al depósito. */
export function Subida({ productId, destino, label, accept, varios = true }: {
  productId: string; destino: Destino; label: string; accept?: string; varios?: boolean;
}) {
  const router = useRouter();
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const [subiendo, setSubiendo] = useState(false);

  async function subir(lista: File[]) {
    setSubiendo(true);
    const errores: string[] = [];
    let ok = 0;
    for (const [i, f] of lista.entries()) {
      setAviso({ texto: `Subiendo ${i + 1} de ${lista.length}: ${f.name}…` });
      try {
        const p = await prepararSubida(productId, destino, f.name, f.size);
        if ("error" in p) { errores.push(p.error!); continue; }
        const { error } = await createClient().storage.from(p.bucket).uploadToSignedUrl(p.path, p.token, f, { contentType: f.type || "application/octet-stream" });
        if (error) { errores.push(`${f.name}: ${error.message}`); continue; }
        const r = await registrarSubida(productId, destino, p.path, destino === "archivo" ? await huella(f) : null);
        if (r.error) errores.push(`${f.name}: ${r.error}`); else ok++;
      } catch {
        errores.push(`${f.name}: se cortó la subida.`);
      }
    }
    setSubiendo(false);
    setAviso(errores.length ? { texto: errores.join(" "), error: true } : { texto: ok === 1 ? "Subido." : `${ok} archivos subidos.` });
    router.refresh();
  }

  return (
    <div>
      <label className="block text-sm font-medium">
        {label}
        <input
          type="file"
          multiple={varios}
          accept={accept}
          disabled={subiendo}
          onChange={(e) => {
            const lista = [...(e.target.files ?? [])];
            e.target.value = "";
            if (lista.length) void subir(lista);
          }}
          className="mt-2 block w-full text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand file:px-4 file:font-semibold file:text-white disabled:opacity-60"
        />
      </label>
      <p role="status" className={`mt-2 text-sm ${aviso?.error ? "text-error" : "text-muted"}`}>{aviso?.texto}</p>
    </div>
  );
}
