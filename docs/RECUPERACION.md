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
| Base de datos y usuarios | Supabase, con copia diaria en el Drive de Tienda Pro | Intacta |
| Claves de producción | Vercel | Intactas |
| Claves locales | `.env.local` | Se vuelven a copiar desde su origen |
| Contenido de los packs | Google Drive | Intacto |
| Evidencias de verificación | `.release/` | Se regeneran |
| Ramas sin subir | Solo en esa PC | **Se pierden: subirlas al terminar cada jornada** |

Antes de abandonar una PC: `git status`, `git stash list` y `git log --branches --not --remotes --oneline`. Los tres deben salir vacíos.

## Copia diaria de la base y los archivos

Un script de Google (`scripts/respaldo/apps-script.gs`) pide cada día `/api/respaldo` y guarda en la carpeta
«Respaldos Tienda Pro (automático)» del Drive de Tienda Pro la base comprimida y los archivos del depósito.
No depende de ninguna computadora, no borra copias viejas y Google avisa por correo si falla.

Para instalarlo: en script.google.com con la cuenta de Tienda Pro, pegar el script y `appsscript.json`,
ejecutar `configurar` y registrar la huella que muestra:
`insert into respaldo_acceso (token_sha256) values ('<huella>');`
Para anular una clave, completar `revocado_at`.

## Recuperar la base

1. Proyecto Supabase nuevo (o el mismo) con las migraciones aplicadas.
2. Descomprimir la copia elegida y, en el editor SQL:
   `select public.respaldo_restaurar($respaldo$<contenido del archivo>$respaldo$::jsonb, 'RESTAURAR');`
   Reemplaza el contenido de las tablas incluidas.
3. Volver a subir los archivos a sus depósitos (el nombre de cada copia es `depósito__ruta__bytes`).

Límites: la copia no incluye contraseñas (cada usuario la restablece; las cuentas se crean de nuevo con el
mismo identificador), ni las conexiones con terceros (se vuelven a vincular). La restauración se probó en la
base de pruebas, no sobre un proyecto Supabase nuevo. `select * from respaldo_comprobar();` compara los datos
reales contra su propia copia: toda la columna `distintas` debe dar 0.
