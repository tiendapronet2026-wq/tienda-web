// Adopción en Tienda PRO: pantallas y datos persistentes, sobre una base propia separada de la tienda.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { crearApp } from "./app.mjs";
import { modulos, nucleo } from "./registro.mjs";
import { sqlite } from "./server.mjs";

test("órdenes, CRM y caja guardan datos que sobreviven al reinicio", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tp-"));
  const levantar = () => {
    const db = sqlite(join(dir, "app.db"));
    return { db, app: crearApp({ db, modulos, nucleo, config: { nombre: "Prueba" }, env: { SETUP_TOKEN: "codigo" } }) };
  };
  const enviar = (app, ruta, body, headers = {}) => app.fetch(new Request(`http://app.test${ruta}`, { method: body ? "POST" : "GET", body, headers }));
  let s = levantar();
  const alta = await enviar(s.app, "/instalar", "token=codigo&correo=a@b.test&password=clave-de-prueba-1");
  const cookie = alta.headers.get("set-cookie").split(";")[0];
  const json = { cookie, "content-type": "application/json" };
  for (const [ruta, datos] of [
    ["ordenes/ordenes", { pedido: "Revisar un pedido demorado" }],
    ["crm/contactos", { nombre: "Cliente de prueba", etapa: "nuevo" }],
    ["caja/movimientos", { concepto: "Venta de prueba", tipo: "ingreso", importe: "100" }],
  ]) assert.equal((await enviar(s.app, `/api/${ruta}`, JSON.stringify(datos), json)).status, 201, ruta);
  s.db.cerrar();
  s = levantar();
  assert.match(await (await enviar(s.app, "/m/crm/contactos", null, { cookie })).text(), /Cliente de prueba/);
  assert.match(await (await enviar(s.app, "/m/caja", null, { cookie })).text(), /100,00/);
  s.db.cerrar();
  rmSync(dir, { recursive: true, force: true });
});
