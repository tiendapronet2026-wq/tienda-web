// Ejecución local: `node app/server.mjs` · respaldo: `... respaldar <archivo>` · recuperación: `... restaurar <archivo>`.
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const DATOS = () => process.env.APP_DB ?? join(AQUI, "datos", "app.db");

export function sqlite(archivo) {
  if (archivo !== ":memory:") mkdirSync(dirname(archivo), { recursive: true });
  const db = new DatabaseSync(archivo);
  return {
    all: async (sql, p = []) => db.prepare(sql).all(...p),
    run: async (sql, p = []) => { const r = db.prepare(sql).run(...p); return { id: Number(r.lastInsertRowid), cambios: Number(r.changes) }; },
    cerrar: () => db.close(),
  };
}

export function respaldar(origen, destino) {
  const db = new DatabaseSync(origen, { readOnly: true });
  db.prepare("VACUUM INTO ?").run(destino);
  db.close();
}
/** Con el servidor detenido. La base anterior queda al lado como `.anterior`. */
export function restaurar(respaldo, destino) {
  const db = new DatabaseSync(respaldo, { readOnly: true });
  const [{ integrity_check: estado }] = db.prepare("PRAGMA integrity_check").all();
  db.close();
  if (estado !== "ok") throw new Error("El respaldo está dañado: no se restaura.");
  if (existsSync(destino)) renameSync(destino, `${destino}.anterior`);
  copyFileSync(respaldo, destino);
}

/** Traduce el pedido de Node al estándar web que entiende la aplicación. */
export function servir(app) {
  return createServer(async (req, res) => {
    let cuerpo = "";
    for await (const d of req) { cuerpo += d; if (cuerpo.length > 110000) return req.destroy(); }
    const r = await app.fetch(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: cuerpo || undefined }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [accion, archivo] = process.argv.slice(2);
  if (accion === "respaldar" || accion === "restaurar") {
    if (!archivo) throw new Error("Indicá el archivo.");
    (accion === "respaldar" ? () => respaldar(DATOS(), resolve(archivo)) : () => restaurar(resolve(archivo), DATOS()))();
    console.log("Listo.");
  } else {
    const { crearApp } = await import("./app.mjs");
    const { modulos, nucleo } = await import("./registro.mjs");
    const config = JSON.parse(readFileSync(join(AQUI, "config.json"), "utf8"));
    const db = sqlite(DATOS());
    const env = { ...process.env };
    const [usuarios] = await db.all("SELECT name FROM sqlite_master WHERE name = '_usuarios'");
    if (!env.SETUP_TOKEN) env.SETUP_TOKEN = randomBytes(12).toString("hex");
    const puerto = Number(process.env.PORT ?? 8788);
    servir(crearApp({ db, modulos, nucleo, config, env })).listen(puerto, "127.0.0.1", () => {
      console.log(`${config.nombre}: http://127.0.0.1:${puerto}`);
      if (!usuarios) console.log(`Primera vez: abrí /instalar con el código ${env.SETUP_TOKEN}`);
    });
  }
}
