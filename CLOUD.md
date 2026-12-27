# Trabajo en la nube

Para continuar Tienda Pro desde una sesión sin la PC de Diego (Claude Code en la web o Cursor Cloud).

1. Clonar el repositorio y leer `AGENTS.md` y `docs/STATUS.md`.
2. Instalar [gitleaks](https://github.com/gitleaks/gitleaks/releases) (gratuito) si no está; sin él, la verificación falla a propósito.
3. `npm ci` y `npm run verificar`. No hacen falta secretos: la compilación usa valores de relleno.
4. Trabajar en una rama y subirla. Lo que no se sube se pierde cuando la sesión termina.

La evidencia de `.release/` es local: una sesión nueva vuelve a verificar todo la primera vez. Si no hay forma de instalar gitleaks, el respaldo manual es **Actions, CI, Run workflow** en GitHub.

Las sesiones en la nube no deben tener la clave de servicio de Supabase ni credenciales de Mercado Pago o Meta.
