# Archivos digitales grandes

El depósito de Supabase (plan gratuito) admite 50 MB por archivo y 1 GB en total. Lo que pesa más
queda en Google Drive y la tienda lo entrega sin copiarlo y sin publicar su enlace.

## Cómo funciona

1. El archivo se sube a Drive con el propio Drive (retoma solo si se corta y muestra el avance).
2. En la ficha, pestaña Archivos, se pega el enlace de uno o varios archivos o de una carpeta. La tienda
   lee nombre, peso, formato y huella SHA-256.
3. Quien compró recibe un enlace de la tienda, cifrado, que vence en una hora. Admite reanudar.
4. Si el archivo cambió desde que se vinculó, no se entrega hasta volver a vincularlo.

## Conectar Drive (una sola vez, sin costo ni facturación)

1. En https://console.cloud.google.com crear un proyecto y habilitar **Google Drive API**.
2. IAM y administración → Cuentas de servicio → crear una (sin roles) → Claves → agregar clave JSON.
3. En Vercel, proyecto `tienda-web`, crear la variable secreta `GOOGLE_DRIVE_CREDENTIAL` (Production)
   con el contenido del JSON y volver a desplegar. No subir ese archivo a Git ni mandarlo por chat.
4. En Drive, compartir la carpeta de productos con el correo de la cuenta de servicio como **Lector**.

## Archivos que tardan más de 5 minutos en bajar

Sin paso extra descarga la propia tienda, y el plan actual de Vercel corta cada descarga a los
5 minutos (unos 750 MB a 20 Mbps). Para varios GB se publica `cloudflare/descargas/worker.js` en la
cuenta de Cloudflare de Tienda Pro (plan gratuito, sin límite de duración de la descarga):

1. Publicar el Worker (`wrangler deploy` en esa carpeta, o desde el panel).
2. Generar una clave aleatoria de 32 caracteres o más y guardarla como secreto `CLAVE` del Worker y
   como `TIENDAPRO_DESCARGAS_CLAVE` en Vercel.
3. En Vercel, `TIENDAPRO_DESCARGAS_URL` con la dirección del Worker.

## Límites

- El espacio de Drive es el de la cuenta (15 GB en el plan gratuito, compartido con Gmail y Fotos).
- Google aplica cuotas de descarga por archivo; no se midieron.
- Las carpetas vinculadas antes de este cambio se siguen entregando como carpeta compartida.
