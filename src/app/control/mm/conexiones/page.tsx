import { StatusPill } from "@/components/mm-control/StatusPill";
import { caja, Seccion, SinDatos, suave } from "@/components/oficina/piezas";
import { cargarOficina } from "@/lib/oficina/datos";
import { avisoDeConsumo, LIMITE_BASE_MB } from "@/lib/oficina/revision";

const TONO = { lista: "ok", apagada: "muted", falta: "warn" } as const;
const NOMBRE = { lista: "Configurada", apagada: "Apagada", falta: "Falta configurar" } as const;

export default async function ConexionesPage() {
  const { conexiones, foto } = await cargarOficina();
  const base = foto && avisoDeConsumo(foto.base_mb, LIMITE_BASE_MB);
  return (
    <div className="space-y-10">
      <Seccion titulo="Conexiones" bajada="Indica si la configuración existe en el servidor. No muestra claves ni prueba el servicio.">
        <ul className={`${caja} divide-y divide-[#2a2f36]`}>
          {conexiones.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div><p className="font-medium">{c.nombre}</p><p className={`text-sm ${suave}`}>{c.detalle}</p></div>
              <StatusPill label={NOMBRE[c.estado]} tone={TONO[c.estado]} />
            </li>
          ))}
        </ul>
      </Seccion>
      <Seccion titulo="Consumo" bajada="Presupuesto de modelos: USD 0. Hay avisos al 50, 70, 85 y 95 % del plan gratuito.">
        {foto && base ? (
          <div className={`${caja} max-w-xl p-4`}>
            <div className="flex justify-between text-sm"><span>Base de datos</span><span className="tabular-nums">{foto.base_mb} de {LIMITE_BASE_MB} MB</span></div>
            <div role="meter" aria-label="Uso de la base" aria-valuenow={base.porcentaje} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 rounded-full bg-[#2a2f36]">
              <div className={`h-2 rounded-full ${base.porcentaje >= 85 ? "bg-red-400" : base.porcentaje >= 50 ? "bg-amber-400" : "bg-emerald-400"}`} style={{ width: `${Math.min(100, base.porcentaje)}%` }} />
            </div>
            <p className={`mt-3 text-sm ${suave}`}>Mensajes guardados en 30 días: {foto.mensajes_30d}</p>
          </div>
        ) : <SinDatos />}
      </Seccion>
    </div>
  );
}
