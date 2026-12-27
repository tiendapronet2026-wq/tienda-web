# Recuperar Tienda Pro en otra PC

Tiempo estimado de verificación: menos de dos minutos después de instalar. No hace falta ninguna unidad ni carpeta en particular.

1. Instalar Git (`winget install --id Git.Git --exact --source winget`).
2. Clonar **fuera de OneDrive**, porque `node_modules` tiene miles de archivos:
   ```powershell
   git clone https://github.com/tiendapronet2026-wq/tienda-web.git
   ```
3. Dentro de la carpeta, revisar e instalar lo que falte:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\entorno\preparar.ps1 -Instalar
   ```
   Sin `-Instalar` solo revisa. No pide claves ni toca otros proyectos.
4. `gh auth login` con una cuenta que tenga escritura en el repositorio.
5. En una terminal nueva: `npm run verificar`.
6. Para usar la tienda en local: copiar `.env.example` a `.env.local`, completar los valores desde Supabase y Vercel, y `npm run dev`.
7. En Claude Code, aprobar los conectores de `.mcp.json` e iniciar sesión en cada uno.

Es compatible con el menú **Proyectos Guía**: alcanza con apuntar su entrada a la carpeta clonada. Este repositorio no instala otro menú.

## Dónde vive cada cosa

| Qué | Dónde | Si se pierde la PC |
|---|---|---|
| Código, reglas y documentación | GitHub | Se recupera clonando |
| Base de datos y usuarios | Supabase | Intacta. Comprobar que haya copias: el plan gratuito no las incluye |
| Claves de producción | Vercel | Intactas |
| Claves locales | `.env.local` | Se vuelven a copiar desde su origen |
| Contenido de los packs | Google Drive | Intacto |
| Evidencias de verificación | `.release/` | Se regeneran |
| Ramas sin subir | Solo en esa PC | **Se pierden: subirlas al terminar cada jornada** |

Antes de abandonar una PC: `git status`, `git stash list` y `git log --branches --not --remotes --oneline`. Los tres deben salir vacíos.
