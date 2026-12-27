// Cloudflare Workers con D1. Secretos: SETUP_TOKEN y los que pida cada módulo (ver ../modulos/modulos.json).
import { crearApp } from "./app.mjs";
import config from "./config.json";
import { modulos, nucleo } from "./registro.mjs";

let app = null;
export default {
  fetch(request, env) {
    const db = {
      all: async (sql, p = []) => (await env.DB.prepare(sql).bind(...p).all()).results,
      run: async (sql, p = []) => { const r = await env.DB.prepare(sql).bind(...p).run(); return { id: r.meta.last_row_id, cambios: r.meta.changes }; },
    };
    app ??= crearApp({ db, modulos, nucleo, config, env });
    return app.fetch(request);
  },
};
