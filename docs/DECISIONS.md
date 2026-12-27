# Decisiones

Una entrada por decisión, la más nueva arriba. No se borran: si una cambia, se agrega otra que la reemplaza.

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
