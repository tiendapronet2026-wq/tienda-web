# Matriz de transferencia

Qué se tomó del proyecto modelo y de los kits el 26/12/2026. El proyecto modelo es privado y se consultó en solo lectura. **No se trasladó ningún dato, credencial, cliente ni configuración**. Stack de origen: Astro y Cloudflare. Destino: Next.js, Supabase y Vercel.

| Componente | Origen y versión | Compatibilidad | Acción | Destino |
|---|---|---|---|---|
| Reglas para agentes | Kit Maestro 0.2 (`2e6501d`) | Total | Adaptar | `AGENTS.md`, `CLAUDE.md`, `CLOUD.md` |
| Certificación incremental (E-016, E-019) | Proyecto modelo (`37a6452`) | Solo el criterio; el código depende de Cloudflare | Reescribir | `scripts/release/` |
| Publicación de cambios certificados (E-014) | Proyecto modelo (`37a6452`) | Criterio | Adaptar a Vercel | `docs/RELEASE.md` |
| Libro de migraciones | Proyecto modelo (`37a6452`) | Criterio | Reescribir | `supabase/MIGRACIONES.json` |
| Reutilización de evidencia (E-009) | Proyecto modelo (`37a6452`) | Criterio | Adaptar | `.release/` (local) |
| Profesionales, autonomía y reglas | Documento maestro del modelo | Conceptual | Adaptar por rol | `docs/MENTE-MAESTRA-2027.md` |
| Habilidad `visual-first` | Kit Maestro 0.2 | Total | Copiar | `.claude/skills/visual-first` |
| Habilidades `animate` y `emil-design-eng` | Emil Kowalski, MIT | Total | Copiar con licencia | `.claude/skills` |
| Lista de control de PR | Kit Maestro 0.2 | Total | Adaptar, más corta | `.github/pull_request_template.md` |
| Plantillas de brief, diseño, costos y gobierno | Kit Maestro 0.2 | Total | Consultar, no duplicar | Copia privada en la PC |
| Base Maestra | Repositorio privado, versión no comprobada | Por referencia | Pendiente de acceso | Notion, Protocolo maestro 0.15 |
| Tokens visuales | Tienda Pro | Ya existe | Mantener | `src/app/globals.css` |
| Mercado Pago, WhatsApp, entrega digital, CRM de conversaciones | Tienda Pro | Ya existe | Mantener | `src/lib` |
| Pruebas de base con PostgreSQL temporal | Proyecto modelo | Requiere PostgreSQL local | No aplicar ahora | |
| Facturación fiscal, stock físico, turnos, vehículos, RR. HH. | Proyecto modelo | No corresponde al rubro | No aplicar | |
| Workers, D1, colas y despliegue de Cloudflare | Proyecto modelo | Incompatible | No aplicar | |

## Diferencias principales

| Tema | Proyecto modelo | Tienda Pro |
|---|---|---|
| Producto | Físico, con stock y turnos | Digital, con acceso por compra |
| Publicación | Orden propia de despliegue | Vercel publica al integrar en `master` |
| Vuelta atrás | Versión anterior del Worker | Instant Rollback de Vercel |
| Repositorio | Privado | **Público** |
| Cerebro digital | En funcionamiento | Definido, con pantallas y un servicio externo |
| Prueba de base de datos | Automatizada | Pendiente |
