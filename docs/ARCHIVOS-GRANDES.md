# Archivos digitales grandes

El depósito de Supabase (plan gratuito) admite 50 MB por archivo y 1 GB en total. Lo que pesa más
queda en Google Drive y la tienda lo entrega sin copiarlo y sin publicar su enlace.

## Cómo funciona

1. El archivo se sube a Drive con el propio Drive (retoma solo si se corta y muestra el avance).
2. En la ficha, pestaña Archivos, se pega el enlace de uno o varios archivos o de una carpeta. La tienda
   lee nombre, peso, formato y huella SHA-256.
3. Quien compró recibe un enlace de la tienda, cifrado, que vence en una hora. Admite reanudar.
4. Si el archivo cambió desde que se vinculó, no se entrega hasta volver a vincularlo.

## Conectar Drive (una sola vez, sin costo, sin claves que copiar)

Requisito de Google: la cuenta de Tienda Pro debe tener activa la verificación en 2 pasos.

1. Proyecto en Google Cloud (sin facturación) con las API **Drive**, **IAM Credentials** y **Security Token Service**.
2. Cuenta de servicio sin roles y sin claves.
3. IAM → Federación de identidades para cargas de trabajo: grupo y proveedor OIDC con emisor
   `https://oidc.vercel.com/tiendapronet2026-wqs-projects`, público permitido
   `https://vercel.com/tiendapronet2026-wqs-projects`, atributo `google.subject = assertion.sub` y condición
   `assertion.sub == "owner:tiendapronet2026-wqs-projects:project:tienda-web:environment:production"`.
4. Dar a esa identidad el rol **Creador de tokens de cuentas de servicio** solo sobre la cuenta de servicio.
5. En Vercel (Production): `GCP_SERVICE_ACCOUNT` (el correo de la cuenta) y `GCP_WORKLOAD_PROVIDER`
   (`projects/NÚMERO/locations/global/workloadIdentityPools/GRUPO/providers/PROVEEDOR`). Volver a desplegar.
6. En Drive, compartir la carpeta de productos con la cuenta de servicio como **Lector**.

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
