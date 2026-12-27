import { decidirDocumento, decidirOrden } from "@/app/actions/oficina";
import { Formulario } from "@/components/oficina/Formulario";
import { caja, campo, Seccion, suave, Vacio } from "@/components/oficina/piezas";
import { fechaHora } from "@/lib/crm/reglas";
import { cargarOficina, type Orden } from "@/lib/oficina/datos";
import { EQUIPO, esRol } from "@/lib/oficina/equipo";

function Detalle({ o }: { o: Orden }) {
  return (
    <div className="min-w-0">
      <p className="font-medium">{o.titulo}</p>
      <p className={`mt-1 whitespace-pre-wrap text-sm ${suave}`}>{o.detalle}</p>
      <p className={`mt-2 text-xs ${suave}`}>{o.rol ? EQUIPO[o.rol].nombre : "Oficina"}. {o.evidencia}. {fechaHora(o.creada)}</p>
    </div>
  );
}

function Decidir({ id, decision, boton, discreto, tipo = "orden" }: { id: string; decision: string; boton: string; discreto?: boolean; tipo?: "orden" | "documento" }) {
  return (
    <Formulario accion={tipo === "orden" ? decidirOrden : decidirDocumento} boton={boton} discreto={discreto}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
    </Formulario>
  );
}

export default async function DecisionesPage() {
  const { ordenes, documentos } = await cargarOficina();
  const pendientes = ordenes.filter((o) => o.estado === "pending_approval");
  const aprobadas = ordenes.filter((o) => o.estado === "approved");
  const cerradas = ordenes.filter((o) => ["completed", "cancelled"].includes(o.estado)).slice(0, 15);
  const propuestos = documentos.filter((d) => d.status === "propuesto");
  const fila = `${caja} grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center`;

  return (
    <div className="space-y-10">
      <Seccion titulo="Esperan tu decisión" bajada="Solo la cuenta propietaria puede aprobar o rechazar. Aprobar no envía mensajes, no publica y no cobra.">
        {pendientes.length + propuestos.length === 0 ? <Vacio>No tenés decisiones pendientes.</Vacio> : (
          <ul className="space-y-3">
            {pendientes.map((o) => (
              <li key={o.id} className={fila}>
                <Detalle o={o} />
                <div className="flex flex-wrap gap-2"><Decidir id={o.id} decision="aprobar" boton="Aprobar" /><Decidir id={o.id} decision="rechazar" boton="Rechazar" discreto /></div>
              </li>
            ))}
            {propuestos.map((d) => (
              <li key={d.id} className={fila}>
                <div className="min-w-0">
                  <p className="font-medium">Documento para la biblioteca: {d.title}</p>
                  <p className={`mt-1 whitespace-pre-wrap text-sm ${suave}`}>{d.summary}</p>
                  <p className={`mt-2 text-xs ${suave}`}>{esRol(d.role) ? EQUIPO[d.role].nombre : d.role}, {fechaHora(d.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2"><Decidir tipo="documento" id={d.id} decision="aprobar" boton="Aprobar" /><Decidir tipo="documento" id={d.id} decision="retirar" boton="Descartar" discreto /></div>
              </li>
            ))}
          </ul>
        )}
      </Seccion>

      <Seccion titulo="En curso">
        {aprobadas.length ? (
          <ul className="space-y-3">
            {aprobadas.map((o) => (
              <li key={o.id} className={`${caja} space-y-4 p-4`}>
                <Detalle o={o} />
                <Formulario accion={decidirOrden} boton="Cerrar con evidencia" discreto>
                  <input type="hidden" name="id" value={o.id} />
                  <input type="hidden" name="decision" value="cerrar" />
                  <label className="block text-sm">Qué se hizo y cómo se comprobó<textarea name="evidencia" rows={2} required minLength={10} maxLength={1000} className={campo} /></label>
                </Formulario>
              </li>
            ))}
          </ul>
        ) : <Vacio>No hay órdenes aprobadas sin cerrar.</Vacio>}
      </Seccion>

      {cerradas.length > 0 && (
        <Seccion titulo="Historial">
          <ul className={`${caja} divide-y divide-[#2a2f36] text-sm`}>
            {cerradas.map((o) => (
              <li key={o.id} className="p-4">
                <p>{o.titulo}</p>
                <p className={`mt-1 ${suave}`}>{o.estado === "completed" ? o.resultado : "Rechazada"}</p>
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </div>
  );
}
