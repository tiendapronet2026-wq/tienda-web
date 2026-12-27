# Herramientas

Todo es gratuito. Antes de agregar algo: fuente oficial, licencia, versión, costo y una necesidad concreta que lo existente no resuelva.

## En la PC

| Herramienta | Versión comprobada | Licencia | Para qué |
|---|---|---|---|
| Git | 2.55.0 | GPL-2.0 | Versionado |
| GitHub CLI | 2.100.0 | MIT | Repositorio y PR |
| Node.js y npm | 24.22.1 y 11.19.1 | MIT y Artistic-2.0 | Ejecutar y compilar (mínimo: Node 22) |
| gitleaks | 8.30.1 | MIT | Detectar secretos |
| PGlite | Ver `package.json` | Apache-2.0 | PostgreSQL embebido, solo para pruebas |

Opcionales, no hacen falta para verificar ni publicar: Vercel CLI (69.10.0, Apache-2.0, instalada con la cuenta propietaria), Supabase CLI, Docker y PostgreSQL.

## Conectores (`.mcp.json`)

| Conector | Alcance | Estado |
|---|---|---|
| `supabase-tiendapro` | Solo lectura, solo este proyecto | Declarado, falta iniciar sesión |
| `vercel` | Según la cuenta que inicie sesión | Declarado. El 26/12/2026 se usó Vercel CLI con la cuenta propietaria |

Mercado Pago y Meta no tienen conector para agentes a propósito: mueven dinero y mensajes, y la tienda ya los integra en el servidor.

## Habilidades de Claude Code

| Habilidad | Fuente y licencia | Estado |
|---|---|---|
| visual-first | Kit propio | Activa, bajo demanda |
| emil-design-eng, animate | Emil Kowalski, MIT | Activas, bajo demanda |
| frontend-design | Complemento oficial de Anthropic | Activa si está instalada |
| impeccable | Complemento de terceros | Opcional, apagada |
| ui-ux-pro-max | Requiere Python | No instalada |
| vercel (0.56.0) | Complemento oficial de Vercel, Apache-2.0, sin costo. Envía telemetría de uso, se apaga con `VERCEL_PLUGIN_TELEMETRY=off` | Activa solo en la carpeta de Tienda Pro |
| ponytail, OmniRoute, Graphify | | No instaladas: sin necesidad actual |
