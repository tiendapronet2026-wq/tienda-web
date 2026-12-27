# Estado de Tienda Pro

Actualizado: 26/12/2026. Commit de producción revisado: `296414d` (10/10/2026).
**Comprobado** = visto funcionando o ejecutado. **Implementado** = existe en el código, sin prueba de punta a punta. **Pendiente** = falta hacerlo.

## Qué funciona y qué no

| Área | Estado | Detalle |
|---|---|---|
| Sitio público e ingreso | Comprobado | Las páginas responden y las áreas privadas exigen sesión |
| Lint, pruebas unitarias y compilación | Comprobado | Verificador local, ver `docs/RELEASE.md` |
| Catálogo, precios, costos y presupuestos | Implementado | Con pruebas unitarias; sin recorrido con datos reales en esta revisión |
| Carrito, checkout y pedidos | **En riesgo** | Ver el bloqueo 1 |
| Mercado Pago | Implementado | OAuth, Orders y webhook con firma; apagado por flags, sin cobro real |
| Entrega digital | Implementado | Permisos por compra y "Mis compras"; falta el recorrido real |
| WhatsApp y Messenger | Implementado | Bot por reglas y panel de conversaciones; apagados por flags |
| CRM | Parcial | Hay clientes y conversaciones; falta el embudo de interesados con seguimiento |
| Campañas de Meta | Pendiente | Solo existe la atribución de ventas por enlace |
| Mente Maestra | Parcial | Pantallas en `/control/mm` conectadas a un servicio externo; `src/lib/agents` es una simulación |
| SEO básico | Pendiente | No hay `robots.txt` ni `sitemap.xml` |
| Portada | Pendiente | Todavía describe la plataforma anterior, no la tienda de productos digitales |
| Fábrica de tiendas y SaaS | Conservado | Varias pantallas usan datos de demostración |

## Bloqueos

1. **El checkout publicado probablemente no pueda crear pedidos.** Según el PR 33, la migración `20261016020000_tiendapro_pilot_digital_1000` ya está aplicada y quita al usuario el permiso de insertar pedidos. El código publicado todavía inserta como usuario; el PR 33 lo corrige. Falta confirmarlo en la base e integrar el PR.
2. **Permiso de escritura en GitHub** para la cuenta con la que se trabaja en esta PC.
3. **Supabase:** nadie comprobó desde esta PC qué migraciones y políticas están aplicadas.
4. **Vercel:** sin acceso de lectura a despliegues y variables.
5. **Contenido del pack:** falta documentar el derecho de reventa. Sin eso no se vende.
6. **WhatsApp:** faltan el número y aceptar los costos de mensajería de Meta.
7. **Cobro de prueba de ARS 1.000:** requiere autorización.

## Orden comercial

1. Integrar el PR 33 y confirmar que un pedido se crea.
2. Cobro de prueba con Mercado Pago, entrega y devolución.
3. Pack digital: derechos, contenido, precio y ficha ([lista](digital-pack-go-live-checklist.md)).
4. Portada y ficha enfocadas en productos digitales, SEO básico y cabeceras de seguridad.
5. WhatsApp y embudo de interesados en el CRM.
6. Mente Maestra con los primeros profesionales ([definición](MENTE-MAESTRA-2027.md)).
7. Campañas de Meta, con presupuesto aprobado.

## Deuda registrada

- Hay pantallas de otro negocio dentro de este repositorio público (`src/app/control/mm/proyectos/casa-leon` y rutas asociadas). Separarlas en un cambio propio, sin perder funciones.
- Las pruebas SQL de `supabase/tests/isolated` necesitan PostgreSQL y un archivo base que ya no está en `migrations`. No se ejecutan.
- Las ramas remotas ya integradas se pueden borrar con autorización.
