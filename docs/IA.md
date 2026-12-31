# IA de la tienda (Cloudflare Workers AI)

`pedirIA(mensajes)` (`src/lib/ia/cliente.ts`, solo servidor) pide texto al Worker `tiendapro-ia`
de la cuenta de Cloudflare de Tienda Pro. No hay tokens ni claves que copiar: la tienda firma cada
pedido y el Worker comprueba la firma con la clave pública de `/api/ia/clave`.

- Costo: cuota gratuita de 10.000 neurons por día (se reinicia a las 00:00 UTC). En el plan
  gratuito, al agotarse los pedidos fallan; no se cobra. No pasar la cuenta a Workers Paid.
- `pedirIA` no lanza errores: si devuelve `ok: false`, quien llama usa su regla o plantilla.
- Modelos permitidos: ver `MODELOS` en `cloudflare/ia/worker.js`. Tope de 1024 tokens por respuesta.
- Publicar cambios: en el panel de Cloudflare, Worker `tiendapro-ia`, Edit code, pegar
  `cloudflare/ia/worker.js` y Deploy. El binding de Workers AI se llama `AI`.
- No mandar datos personales que no hagan falta para la respuesta.
