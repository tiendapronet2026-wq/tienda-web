# Módulos instalados (Kit Maestro Alquimia)

Núcleo de cada función con sus pruebas. La interfaz, la base de datos y las conexiones las define cada proyecto.

| Módulo | Versión | Origen | Permisos | Variables |
|---|---|---|---|---|
| Finanzas e indicadores | 1.0.0 | nba@d5b105a6 | Solo lectura agregada. | — |
| Conexiones: comprobación real de estado | 1.0.0 | cobre@2371720 | Solo comprueba; no guarda credenciales. | — |
| Verificación incremental | 1.0.0 | base@65b9632 | Solo lectura y pruebas locales. | — |
| Cerebros y profesionales digitales | 1.0.0 | nba@66559e1e | Ninguna escritura; publicar, enviar o gastar exige aprobación humana. | — |
| Órdenes de trabajo | 1.0.0 | nba@66559e1e | Crea propuestas; no ejecuta sin aprobación. | — |
| CRM: contactos, cuentas y correo | 1.0.0 | nba@66559e1e | Arma borradores; no envía. | — |
| Caja y cobranzas: importes y recargos | 1.0.0 | nba@66559e1e | Cálculo puro; no mueve fondos. | — |

Probar: `node --test` dentro de `modulos/`. Facturación instala sus dependencias con `npm ci` en `modulos/facturacion`.
