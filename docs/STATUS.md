# Estado de Tienda Pro

Actualizado: 31/12/2026. En producción: la etapa 2 completa (PR 35, `98b0256`), con las migraciones `20261227010000` a `040000` aplicadas, y la entrega privada. Versión anterior al PR 35: `c4aa3dc`, que ya no puede crear pedidos con la base actual.

| Palabra | Significa |
|---|---|
| Existente | Ya estaba y se conserva |
| Adaptado | Se tomó una idea de otro proyecto y se reescribió acá |
| Implementado | Está en el código |
| Certificado | Pasó `npm run verificar`, con pruebas de base embebida si toca datos |
| Publicado | Está en producción |
| Bloqueado | Depende de algo externo |

## Adopción de ALQUIMIA (31/12)

Referencia: Documento Maestro ALQUIMIA 1.13.0 y Kit 1.22.0 (`3d78464`). Tienda Pro tiene arquitectura propia: se adaptan los módulos sobre su base; no se instala la aplicación del Kit al lado.

| Cambio | Estado |
|---|---|
| Seguridad Digital pasa a llamarse Carlos (mismo rol, permisos y memoria) | Publicado (PR 73). Migración sin aplicar: `20261231960000_tiendapro_carlos.sql` |
| Administración: menú agrupado por Ventas, Catálogo, Gestión y Costos; acceso a FARO para quien opera Control | Publicado (PR 73) |
| Oficina Digital con los colores y componentes de la tienda (se retira su paleta oscura) | Publicado (PR 73); falta revisión visual con sesión |
| Control: fuera del menú las pantallas sin datos reales (rutas conservadas) | Publicado (PR 73) |
| Biblioteca Maestra de ALQUIMIA | Pendiente: es propia de ALQUIMIA y este repositorio es público |
| Órdenes de trabajo del PR 37 | Duplican la mesa de decisiones (`bridge_tasks`): no integrar |

## Componentes

| Componente | Estado | Rama o detalle |
|---|---|---|
| Patrimonio digital (colección, ubicación, huella, respaldo, historial, estados por archivo y capacidad en `/admin/inventario`) | Implementado, certificado y publicado | PR 47 y siguiente; migración `20261231200000` aplicada en producción. Drive no se puede medir desde la tienda |
| Seguridad y respaldo (copia diaria de base y archivos al Drive de Tienda Pro, restauración probada en base de pruebas, escaneo de secretos en GitHub) | Funcionando desde el 31/12: primera copia con 331 filas y 7 archivos | PR 57; `docs/RECUPERACION.md`. `master` protegida contra borrado y reescritura (31/12) |
| Jornadas automáticas de los profesionales: once tareas por producto, cada diez minutos en la base | Implementado, certificado | PR 49; migración `20261231300000` aplicada en producción. Equipo nombrado el 31/12: FARO más diez |
| IA de los profesionales (Workers AI gratuito), conversaciones, coordinación diaria de FARO | Implementado | `workers/ia`, `src/lib/ia`, migración `20261231600000` |
| Reglas, verificador incremental y recuperación | Adaptado, certificado, publicado | PR 34 |
| Checkout: pedido atómico, precio en servidor, idempotencia, piloto restringido | Implementado, certificado | PR 35. Publicado |
| Webhook de Mercado Pago y entrega tras pago acreditado | Existente, corregido y certificado | Publicado. Sin cobro real |
| Portada "Próximamente" | Implementado, certificado, publicado | PR 34. El catálogo se conserva oculto |
| CRM: clientes, oportunidades, bandeja, pedidos y pagos, archivos, seguimiento, indicadores | Implementado, certificado | PR 35. Publicado |
| Inventario digital con control de derechos | Implementado, certificado | PR 35. Publicado |
| Mente Maestra: oficina, decisiones, reuniones, biblioteca, universidad, conexiones y consumo | Adaptado, certificado | PR 35. Publicado |
| Servicio externo M&M (`/control/mm`) | Existente | Se conserva |
| Política de privacidad y eliminación de datos | Implementado, certificado, publicado | PR 36 |
| Entrega privada: archivo en depósito cerrado y enlace que vence | Implementado, certificado | Publicado, con un archivo original de prueba. Falta probar la descarga con una compra |
| Gestión de correo | Pendiente | Casilla de Tienda Pro definida, sin conectar |
| WhatsApp | Publicado: guarda lo recibido y el asistente está encendido | Recepción comprobada con un mensaje real el 27/12 |
| Messenger | Existente, bloqueado | Página en el portafolio y `META_PAGE_ID` cargado. Faltan el token de página y la revisión de Meta |
| Facebook e Instagram: publicar y programar desde `/admin/integraciones` | Implementado, sin certificar contra Meta | App con permisos de publicación y usuario del sistema asignado. Falta un token del usuario del sistema con esos permisos; usa `META_SOCIAL_TOKEN` o `WHATSAPP_ACCESS_TOKEN` |
| Pack +150 | Bloqueado | Sin licencia de reventa acreditada. La base impide venderlo |
| Campañas de Meta | Pendiente | Requiere presupuesto aprobado |
| Fábrica de tiendas y SaaS | Existente | Se conserva sin ampliarse |

La certificación vigente de cada rama se consulta con `npm run verificar:estado`.

## Asistente comercial, categorías e informes

- El asistente de WhatsApp y Facebook ofrece solo productos digitales activos, visibles, con precio, derechos acreditados y archivo de entrega activo. Sin productos así, registra la consulta. El enlace va a `/comprar/<slug>`, que funciona con la tienda cerrada y muestra solo productos autorizados.
- Responde solo a quien escribe primero. Se enciende con `TIENDAPRO_WHATSAPP_SALES_ENABLED=1`.
- Categorías digitales genéricas con las portadas del kit gráfico. Impresión 3D, grabado láser y personalizados se cargan como productos físicos (costos y cotizaciones ya existen).
- Informes por día en `/admin/informes`. Procedimientos comerciales en la biblioteca de la Mente Maestra.

## Asistente, CRM y fidelización (31/12)

- Publicado (PR 60, migración `20261231500000_tiendapro_fidelizacion` aplicada): estado del pedido hecho desde el enlace de la conversación, envío fallido visible en la bandeja, audios y documentos registrados, correo y productos consultados en la ficha del cliente.
- Cupón del 10 % por 30 días y un solo uso al pagar una compra. Certificado con base de pruebas; sin compra real.
- Lu usa la capa de IA común y, si falla o está apagada, contesta por reglas.
- Pendiente: ninguna respuesta de WhatsApp se comprobó todavía. Meta muestra un aviso de método de pago faltante. Sin envío de correo.

## Carga de productos (31/12)

- En Administración, Productos: ficha por pestañas (general, precio y promoción, archivos, imágenes, stock y envío, venta, costos), estados de borrador a archivado, duplicar, previsualizar, importar y exportar.
- Los archivos se suben desde el navegador directo al depósito privado. Límite del plan gratuito: 50 MB por archivo y 1 GB en total. Lo más pesado queda en Drive: con la cuenta de servicio conectada se importa por enlace y se entrega con descarga protegida (pendiente de conectar, `docs/ARCHIVOS-GRANDES.md`).
- Sin derecho de venta acreditado, el archivo se guarda pero no se entrega ni se publica.
- Banners propios en Promociones, con vigencia y conteo de clics. El precio promocional lo calcula la base.
- Circuito comercial: la ficha anota cada novedad en `product_events`; la reparte la Dirección General.
- El cobro no cambió: sigue limitado al piloto.
- Migración: `20261231100000_tiendapro_ficha_producto`, aplicada.
- Certificado en producción (31/12) con un producto rotulado [PRUEBA], luego archivado: alta, imágenes, archivos, descarga, edición, promoción, banner, vista previa, tareas del equipo y ancho de 390 y 820 px. Sin probar: Drive real y la ficha pública, porque la tienda sigue cerrada.
- Cobro en línea inhabilitado (`TIENDAPRO_MP_ORDERS_CHECKOUT_ENABLED=0`) hasta certificarlo. El registro de pedidos sigue habilitado.

## Circuito de Mercado Pago (31/12)

- Devolución total: marca el pedido como devuelto y retira el acceso digital. Cada pago y devolución queda en `payments` (migración `20261231800000`, aplicar antes de publicar).
- En el pedido: "Conciliar con Mercado Pago" vuelve a consultar el estado.
- Modo de prueba: un pedido `[DIGITAL_TEST]` de un administrador ofrece "Pagar en modo de prueba". No usa el interruptor público. Probado el 31/12: Mercado Pago rechaza las credenciales TEST en la API de órdenes; hace falta un vendedor y un comprador de prueba, y cargar la credencial de producción del vendedor de prueba en `MERCADOPAGO_TEST_ACCESS_TOKEN`.
- Contracargos: la API de órdenes no informa un estado propio; se revisan en el panel de Mercado Pago.

## Para completar la venta

1. Atender solo a quien escribe primero, con seguimiento dentro de las 24 horas.
2. Resolver el rechazo de Mercado Pago al crear el pago (`UNAUTHORIZED` de políticas): revisar la aplicación en el panel de desarrolladores.
3. Confirmar precio y venta del kit «Vendé con números claros». Está cargado, con archivo de entrega, sin publicar.
4. Resolver el alojamiento: el plan gratuito de Vercel no admite uso comercial.
5. Un cobro real de prueba, solo con autorización, para certificar pago y descarga. La entrega se probó sin cobro el 27/12.

El 31/12 se ocultaron del catálogo los 6 productos físicos de muestra (se revierte con `catalog_visible`) y se corrigió el registro de compradores nuevos, que perdía el carrito y terminaba en «acceso denegado».

## Variables nuevas

| Variable | Efecto |
|---|---|
| `TIENDAPRO_SITIO_PUBLICO=abierto` | Muestra el catálogo en lugar de "Próximamente" |
| `TIENDAPRO_PILOT_ALLOWED_EMAILS` | Quién puede comprar el piloto. Vacía: nadie |
| `TIENDAPRO_WHATSAPP_RECEPCION=1` | Guarda mensajes entrantes sin responder |
| `TIENDAPRO_WHATSAPP_ENVIO=1` | Permite responder a mano desde la bandeja, dentro de las 24 horas. No enciende el asistente |

## Deuda registrada

- Hay pantallas de otro negocio dentro de este repositorio público (`src/app/control/mm/proyectos/casa-leon` y rutas asociadas). Separarlas en un cambio propio, sin perder funciones.
- Las vistas previas de Vercel parecen usar la misma base que producción. Confirmarlo y separarlas cuando no tenga costo.
- Comparar los cerca de 25 archivos sin publicar de la computadora anterior.
- Gratis y recomendado: 2FA en Vercel, y análisis de secretos con protección de push en GitHub.
- Las ramas remotas ya integradas se pueden borrar con autorización.

## Alojamiento en Cloudflare (31/12): no se migra

- La tienda compila y funciona en un Worker (`tienda-web`, vinculado a este repositorio). Muestra: 107 pedidos sin errores a páginas livianas.
- Consumo medido: CPU mediana 11,7 ms y percentil 99 de 148 ms. El plan gratis permite 10 ms por pedido, así que no entra.
- Producción sigue en Vercel Hobby, que no permite vender. Para abrir la venta falta decidir el alojamiento; nada se contrató.
- El Worker queda sin dirección pública (`workers_dev: false`). Para volver a medir, cambiarlo a `true`.
