# Tienda Pro: instrucciones para agentes

Fuente única de reglas del repositorio `tiendapronet2026-wq/tienda-web` (rama `master`). Claude Code la lee desde `CLAUDE.md`; Cursor, desde `.cursor/rules`. **El repositorio es público**: nada interno, personal ni de otros negocios.

## Misión

Tienda Pro es una **tienda online de productos digitales** (archivos, cursos y packs) con administración comercial propia. Objetivo: vender, cobrar y entregar de punta a punta.

1. Captar interesados por WhatsApp y Messenger, y seguirlos en el CRM.
2. Administrar productos, precios, pedidos y ventas.
3. Cobrar con Mercado Pago y entregar de forma segura solo a quien pagó.
4. Atraer clientes con campañas de Meta.
5. Operar con profesionales digitales coordinados por **Mente Maestra (M&M)**, el cerebro exclusivo de Tienda Pro ([definición](docs/MENTE-MAESTRA-2027.md)).

La fábrica de tiendas, el modo SaaS, el showroom y los costos de producción **se conservan sin ampliarse**. ALQUIMIA aporta conocimiento y nunca es una dependencia obligatoria: la tienda funciona sin ella.

Principios: atractiva, útil, económica, simple y segura. Orden de trabajo y estado real: [docs/STATUS.md](docs/STATUS.md).

## Reglas que no se negocian

- **Costo adicional cero.** Ninguna suscripción, API paga ni facturación sin autorización de Diego.
- **Requieren autorización expresa:** gastos, cambios destructivos, migraciones remotas, encender flags de venta, cobros reales, mensajes a clientes, permisos sensibles y visibilidad del repositorio.
- **Aislamiento.** Solo este repositorio, su Supabase `dnptsudsxrcamtxfiszh` y su Vercel `tienda-web`. No usar datos, cuentas ni credenciales de otros negocios. La referencia `lwenyboejvwuopsenrwx` es obsoleta.
- **Secretos** solo en Vercel o en `.env.local`; nunca en Git, en el chat ni en el cliente. `createAdminClient()` solo en servidor.
- **Precio, stock, permisos y acceso digital se deciden en el servidor**, con RLS en cada tabla nueva. Ocultar una pantalla no es un permiso.
- **Sin invenciones.** Un dato que no se comprobó se informa como pendiente. Los datos de demostración se rotulan como tales.
- No borrar funciones existentes ni reconstruir lo que ya funciona.

## Cómo se trabaja

1. Rama desde `master`, un objetivo por rama, cambio mínimo que resuelva la causa.
2. Buscar en el repositorio antes de crear: componentes, `src/lib` y migraciones existentes.
3. Mientras se trabaja, correr solo la prueba del archivo tocado (`npx vitest run ruta`).
4. Confirmar y ejecutar **una vez** `npm run verificar`: reutiliza lo vigente y repite solo lo afectado ([docs/RELEASE.md](docs/RELEASE.md)).
5. PR, vista previa de Vercel, integración a `master`, `npm run verificar:produccion`.
6. Actualizar `docs/STATUS.md` si cambió el estado y `docs/DECISIONS.md` si se tomó una decisión.

Las migraciones ya registradas en `supabase/MIGRACIONES.json` no se editan: se agrega otra. GitHub Actions es un respaldo manual, no una condición para publicar.

## Mapa del código

| Tema | Lugar |
|---|---|
| Tienda, carrito, checkout, mis compras | `src/app`, `src/app/actions`, `src/lib/cart`, `src/lib/checkout` |
| Administración comercial | `src/app/admin` |
| Pagos y conexiones | `src/lib/integrations`, `src/app/api/webhooks`, `src/app/api/integrations` |
| Entrega digital | `src/lib/digital` |
| Conversaciones y atribución de ventas | `src/lib/sales` |
| Mente Maestra | `src/app/control/mm`, `src/lib/mm-control`, `src/lib/bridge` |
| Precios y costos | `src/lib/pricing-engine.ts`, `src/lib/channel-*`, `src/lib/cost-engine.ts` |
| Fábrica y SaaS (conservar) | `src/lib/installer`, `core`, `modules`, `plans`, `tenant`; `src/app/app` |

Colores y tipografía: `src/app/globals.css`. Diseño primero en móvil, una acción principal por bloque, con las habilidades de [docs/TOOLS.md](docs/TOOLS.md).

## Al cerrar una entrega

Informar qué cambió, con qué evidencia y qué falta, separando **comprobado**, **implementado**, **certificado** y **pendiente**.
