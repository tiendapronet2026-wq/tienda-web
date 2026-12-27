import { test } from "node:test";
import assert from "node:assert/strict";
import { orderKey, isStatusQuery } from "../../src/equipo/orders.mjs";

test("órdenes: la clave evita duplicados y distingue consultas de estado", () => {
  assert.equal(orderKey("lu", "Llamar al cliente", "2027-01-02"), orderKey("lu", "Llamar al cliente", "2027-01-02"));
  assert.notEqual(orderKey("lu", "Llamar al cliente", "2027-01-02"), orderKey("lu", "Llamar al cliente", "2027-01-03"));
  assert.equal(isStatusQuery("hola"), false);
});
