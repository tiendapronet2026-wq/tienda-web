# Estado de Tienda Pro

Actualizado: 26/12/2026. En producción: `a8c25e9` (26/12/2026, PR 34), con la portada "Próximamente" y el entorno 2027. `npm run verificar:produccion`: 11 de 11. Versión anterior para volver atrás: `296414d`. **El resto de la etapa 2 no está publicado.**

| Palabra | Significa |
|---|---|
| Existente | Ya estaba y se conserva |
| Adaptado | Se tomó una idea de otro proyecto y se reescribió acá |
| Implementado | Está en el código |
| Certificado | Pasó `npm run verificar`, con pruebas de base embebida si toca datos |
| Publicado | Está en producción |
| Bloqueado | Depende de algo externo |

## Componentes

| Componente | Estado | Rama o detalle |
|---|---|---|
| Reglas, verificador incremental y recuperación | Adaptado, certificado, publicado | PR 34 |
| Checkout: pedido atómico, precio en servidor, idempotencia, piloto restringido | Implementado, certificado | PR 33. Migración `20261227010000` sin aplicar |
| Webhook de Mercado Pago y entrega tras pago acreditado | Existente, corregido y certificado | PR 33. Sin cobro real |
| Portada "Próximamente" | Implementado, certificado, publicado | PR 34. El catálogo se conserva oculto |
| CRM: clientes, oportunidades, bandeja, pedidos y pagos, archivos, seguimiento, indicadores | Implementado, certificado | PR 35. Migración `20261227020000` sin aplicar |
| Inventario digital con control de derechos | Implementado, certificado | PR 35. Migración `20261227030000` sin aplicar |
| Mente Maestra: oficina, decisiones, reuniones, biblioteca, universidad, conexiones y consumo | Adaptado, certificado | PR 35. Migración `20261227040000` sin aplicar |
| Servicio externo M&M (`/control/mm`) | Existente | Se conserva |
| Gestión de correo | Bloqueado | Sin casilla autorizada para Tienda Pro |
| WhatsApp | Implementado, bloqueado | Meta todavía revisa la cuenta y el número no está verificado |
| Messenger | Existente, bloqueado | Sin página de Facebook en el portafolio comercial |
| Pack +150 | Bloqueado | Sin licencia de reventa acreditada. La base impide venderlo |
| Campañas de Meta | Pendiente | Requiere presupuesto aprobado |
| Fábrica de tiendas y SaaS | Existente | Se conserva sin ampliarse |

La certificación vigente de cada rama se consulta con `npm run verificar:estado`.

## Para publicar

1. Iniciar sesión en Supabase y comprobar migraciones, permisos y políticas reales. **Nadie lo comprobó todavía.**
2. Autorización de Diego y copia previa. Aplicar en orden `20261227010000`, `020000`, `030000` y `040000`.
3. Definir `TIENDAPRO_PILOT_ALLOWED_EMAILS` en Vercel con los usuarios de prueba.
4. Integrar el PR 35, que contiene al 33, y correr `npm run verificar:produccion`.
5. Cobro de prueba de ARS 1.000 con el archivo original de prueba, solo con autorización.

## Variables nuevas

| Variable | Efecto |
|---|---|
| `TIENDAPRO_SITIO_PUBLICO=abierto` | Muestra el catálogo en lugar de "Próximamente" |
| `TIENDAPRO_PILOT_ALLOWED_EMAILS` | Quién puede comprar el piloto. Vacía: nadie |
| `TIENDAPRO_WHATSAPP_RECEPCION=1` | Guarda mensajes entrantes sin responder |

## Deuda registrada

- Hay pantallas de otro negocio dentro de este repositorio público (`src/app/control/mm/proyectos/casa-leon` y rutas asociadas). Separarlas en un cambio propio, sin perder funciones.
- Las vistas previas de Vercel parecen usar la misma base que producción. Confirmarlo y separarlas cuando no tenga costo.
- Comparar los cerca de 25 archivos sin publicar de la computadora anterior.
- Gratis y recomendado: 2FA en Vercel, y análisis de secretos con protección de push en GitHub.
- Las ramas remotas ya integradas se pueden borrar con autorización.
