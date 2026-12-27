# Verificación, publicación y vuelta atrás

## Verificar

```bash
npm run verificar
```

Certifica **un commit exacto**, en orden de costo, y se detiene ante el primer fallo.

| Compuerta | Qué comprueba | Se reutiliza |
|---|---|---|
| arbol-limpio | No hay cambios sin confirmar | Nunca |
| migraciones | Nadie editó, borró ni olvidó registrar una migración | Nunca |
| verificador | Las pruebas del propio verificador | Nunca |
| secretos | gitleaks sobre todo el historial de la rama | Nunca |
| dependencias | Sin vulnerabilidades altas ni críticas | Nunca |
| instalacion | `npm ci` | Si no cambió `package-lock.json` ni Node |
| base-datos | Todas las migraciones y sus permisos en una base embebida | Si no cambió `supabase/` |
| lint, pruebas, compilacion | Las tres en paralelo | Si nada de lo cambiado las afecta |

Una aprobación se reutiliza solo si es la última corrida de esa compuerta, tiene menos de 7 días y coinciden comando, versión de Node y archivos `.env`. Los documentos no invalidan nada; un archivo que el verificador no reconoce invalida todo. **Omitida nunca cuenta como aprobada.** Cada resultado se guarda al terminar en `.release/`, así que una corrida interrumpida retoma desde ahí.

| Orden | Uso |
|---|---|
| `npm run verificar -- --completa` | Repetir todo, por ejemplo antes de un cambio de pagos |
| `npm run verificar:estado` | Ver la última evidencia |
| `npm run verificar:produccion` | Comprobar el sitio publicado, solo lectura |
| `npm run verificar -- registrar-migraciones` | Registrar una migración nueva |

Un falso positivo de secretos se revisa a mano y se anota por huella en `.gitleaksignore`. Nunca se excluye una carpeta entera.

**Lo que no cubre:** el estado real de la base, los flujos con sesión iniciada y los pagos reales. Un cambio en esas áreas necesita su propia prueba.

## Publicar

1. `npm run verificar` termina en `CERTIFICADO` sobre el commit a publicar.
2. PR a `master` y revisión de la vista previa de Vercel en móvil y escritorio.
3. Si hay migración: autorización de Diego, copia previa, y **código compatible con la base antes y después**.
4. Integrar. Vercel publica `master` por su cuenta.
5. `npm run verificar:produccion` y actualizar `docs/STATUS.md`.

Los cambios autorizados y certificados se publican sin otra confirmación. Las excepciones están en `AGENTS.md`.

## Volver atrás

- **Código:** en Vercel, Deployments, elegir el despliegue anterior y **Promote to Production** o **Instant Rollback**. Después, `git revert` en una rama para que `master` coincida.
- **Función comercial:** apagar su variable `TIENDAPRO_*_ENABLED` en Vercel y volver a desplegar.
- **Base de datos:** una migración nueva que corrija. No se borra ni se edita la anterior.

## GitHub Actions

`ci.yml` quedó como respaldo manual (Actions, CI, Run workflow). La verificación local lo reemplaza con más controles: agrega secretos, dependencias y migraciones. No es obligatorio para publicar.
