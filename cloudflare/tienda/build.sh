#!/bin/sh
# Compilación de la tienda para Cloudflare Workers (prueba de medición). No la usa Vercel.
set -e
cp cloudflare/tienda/wrangler.jsonc wrangler.jsonc
cp cloudflare/tienda/open-next.config.plantilla open-next.config.ts
export NEXT_PUBLIC_SUPABASE_URL=https://dnptsudsxrcamtxfiszh.supabase.co
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_2mPjWlgtUYVjB8LDC1eg9A_Edk1PdC9
export TIENDAPRO_PLATFORM_DB=1
npm i --no-save @opennextjs/cloudflare@1.21.2 wrangler
npx opennextjs-cloudflare build
