import { decidirDocumento, proponerDocumento } from "@/app/actions/oficina";
import { Formulario } from "@/components/oficina/Formulario";
import { caja, campo, Seccion, suave, Vacio } from "@/components/oficina/piezas";
import { fechaHora } from "@/lib/crm/reglas";
import { cargarOficina, type Documento } from "@/lib/oficina/datos";
import { EQUIPO, esRol, ROLES } from "@/lib/oficina/equipo";

const area = (r: string) => (esRol(r) ? EQUIPO[r].nombre : r);

function Ficha({ d }: { d: Documento }) {
  return (
    <>
      <p className="font-medium">{d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer" className="underline decoration-[#3a4049] underline-offset-4 hover:text-amber-200">{d.title}</a> : d.title}</p>
      <p className={`mt-1 whitespace-pre-wrap text-sm ${suave}`}>{d.summary}</p>
      <p className={`mt-1 text-xs ${suave}`}>{area(d.role)}</p>
    </>
  );
}

export default async function BibliotecaPage() {
  const aprobados = (await cargarOficina()).documentos.filter((d) => d.status === "aprobado");
  const cursos = aprobados.filter((d) => d.kind === "curso");
  const resto = aprobados.filter((d) => d.kind !== "curso");
  return (
    <div className="space-y-10">
      <Seccion titulo="Procedimientos y fuentes" bajada="Lo que el equipo consulta antes de proponer algo. Solo aparece lo aprobado.">
        {resto.length ? <ul className={`${caja} divide-y divide-[#2a2f36]`}>{resto.map((d) => <li key={d.id} className="p-4"><Ficha d={d} /></li>)}</ul> : <Vacio>La biblioteca está vacía.</Vacio>}
      </Seccion>
      <Seccion titulo="Universidad" bajada="Formación gratuita por especialidad. Se da por cumplida cuando queda escrito qué se incorporó. No amplía permisos.">
        {cursos.length ? (
          <ul className={`${caja} divide-y divide-[#2a2f36]`}>
            {cursos.map((d) => (
              <li key={d.id} className="grid gap-4 p-4 md:grid-cols-2">
                <div><Ficha d={d} /></div>
                {d.completed_at ? <p className="text-sm text-emerald-300">Cumplida: {d.evidence} ({fechaHora(d.completed_at)})</p> : (
                  <details>
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Registrar lo aprendido</summary>
                    <Formulario accion={decidirDocumento} boton="Dar por cumplida" discreto>
                      <input type="hidden" name="id" value={d.id} />
                      <input type="hidden" name="decision" value="completar" />
                      <textarea name="evidencia" aria-label="Qué se incorporó" required minLength={10} maxLength={1000} rows={2} className={campo} />
                    </Formulario>
                  </details>
                )}
              </li>
            ))}
          </ul>
        ) : <Vacio>No hay cursos cargados.</Vacio>}
      </Seccion>
      <Seccion titulo="Proponer un documento">
        <div className={`${caja} max-w-2xl p-4`}>
          <Formulario accion={proponerDocumento} boton="Proponer">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">Tipo<select name="kind" className={campo}><option value="procedimiento">Procedimiento</option><option value="fuente">Fuente</option><option value="curso">Curso</option><option value="decision">Decisión</option></select></label>
              <label className="block text-sm">Área<select name="role" className={campo}>{ROLES.map((r) => <option key={r} value={r}>{EQUIPO[r].nombre}</option>)}</select></label>
            </div>
            <label className="block text-sm">Título<input name="title" required minLength={4} maxLength={200} className={campo} /></label>
            <label className="block text-sm">Contenido<textarea name="summary" rows={3} maxLength={4000} className={campo} /></label>
            <label className="block text-sm">Enlace, si tiene<input name="url" type="url" placeholder="https://" className={campo} /></label>
          </Formulario>
        </div>
      </Seccion>
    </div>
  );
}
