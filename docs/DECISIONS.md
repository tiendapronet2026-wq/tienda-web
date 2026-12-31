# Decisiones

Una entrada por decisión, la más nueva arriba. No se borran: si una cambia, se agrega otra que la reemplaza.

## 2026-12-31, continuación

- **FARO (Diego)** es el nombre comercial de la Dirección General. Los identificadores técnicos no cambian.

## 2026-12-31

- **Orden maestra (Diego).** Empresa comercial digital independiente, con productos digitales y físicos. Prioridad: módulo de productos y patrimonio digital. El cerebro se llama temporalmente "Dirección General de Tienda Pro".
- **Jornadas en la base** con `pg_cron`: gratis, sin secretos nuevos y sin llamadas externas. Se descartó el cron de Vercel Hobby, que corre una vez por día.

## 2026-12-26, etapa 2

- **GitHub (Diego).** Se publica con la cuenta propietaria del repositorio, mediante configuración propia de esta carpeta. No se amplían permisos a otras cuentas.
- **Portada "Próximamente" (Diego).** El catálogo queda listo y oculto hasta abrir el sitio con una variable.
- **El pedido se crea en una sola función de base**, con precio y stock leídos ahí. El usuario no vuelve a tener permiso de inserción directa.
- **Derechos de venta en la base.** Un producto digital sin derecho acreditado no se vende ni se entrega, aunque alguien lo active. La planilla nunca importa licencias.
- **Mente Maestra con datos propios y reglas fijas**, sin modelos pagos. Las órdenes usan la tabla `bridge_tasks` existente y no salen a GitHub, porque el repositorio es público. El servicio externo se conserva.
- **Nombres de los profesionales:** pendientes de Diego. Mientras tanto se muestran por su función.
- **Pruebas de base con PGlite**, sin instalar PostgreSQL ni Docker. Reemplaza "no aplicar" de la matriz de transferencia.

## 2026-12-26

- **Misión comercial (Diego).** Tienda de productos digitales con administración propia. SaaS y showroom dejan de ser prioridad, se conservan. Reemplaza la visión de septiembre de 2026.
- **Mente Maestra (Diego)** es el cerebro exclusivo de Tienda Pro. ALQUIMIA solo aporta conocimiento.
- **Costo adicional cero (Diego)** en toda la etapa.
- **Verificación local en lugar de GitHub Actions.** El verificador se probó antes de pasar `ci.yml` a manual.
- **Dependencias.** Next.js 15.3.6 tenía avisos críticos: se pasó a la última 15.x, sin saltar de versión mayor. Vitest 5 y `postcss` corregido por `overrides`.
- **Sin `engines` en `package.json`:** cambiaría la versión de Node en Vercel sin poder comprobarlo.
- **Documentación corta.** Un solo archivo de reglas (`AGENTS.md`) y los demás lo referencian.

## Anteriores vigentes

- 2026-12-09: el rediseño se hace sobre el código existente, sin reconstruir (Diego).
- 2026-09-19: monolito modular en un repositorio, sin microservicios. Ver `architecture-modular.md`.

## 31/12/2026. Ficha de producto

- `digital_delivery_resources` guarda los archivos de cada producto (varios, con versión y huella); `digital_inventory` sigue siendo el registro de patrimonio y derechos.
- Quitar un archivo de una ficha no lo borra del depósito.
- `products.status` describe la situación; el permiso público sigue siendo `is_active` más `catalog_visible`.
- El precio promocional se resuelve en la base al crear el pedido.
- Archivos de más de 50 MB quedan en Drive, privados, y los lee una cuenta de servicio de solo lectura. No se usa R2 porque exige cargar un medio de pago. Un archivo de Drive nunca se entrega con su enlace original.

## 2026-12-31, continuación: nombres del equipo

Los once perfiles originales no se encontraron. Diego eligió usar la lista genérica de ALQUIMIA como propuesta nueva: FARO más diez. Se conservan los nueve roles que ya funcionaban, con nombre propio, y se suma Personas y formación (Caro). No es gestión de personal: solo formación del equipo. Las descripciones son propias de este repositorio.
- La tienda se identifica ante Google con la federación de identidad de Vercel: no existen claves descargables de la cuenta de servicio.

## 2026-12-31, continuación: IA de los profesionales

- Modelo gratuito de Cloudflare Workers AI (10.000 neuronas por día, plan Free sin cobro por exceso) detrás del Worker `workers/ia`.
- Sin claves nuevas: la base emite una ficha de un solo uso y el Worker la canjea con la clave publicable.
- Topes propios: 100 pedidos por día y 40 por profesional. Sin IA, cada circuito sigue con sus reglas.
- La IA redacta y propone; no cambia precios, permisos, cobros, mensajes ni publicaciones. Lo que dice un cliente no entra en la memoria.
- Se apaga con `update public.ai_config set enabled = false`.
