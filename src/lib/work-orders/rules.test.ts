import { describe, expect, it } from "vitest";
import { nextStatuses, parseWorkOrder } from "./rules";

const form = (data: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
};

describe("órdenes de trabajo", () => {
  it("no permite saltar la aprobación", () => {
    expect(nextStatuses("pendiente")).toEqual(["aprobada", "cancelada"]);
    expect(nextStatuses("completada")).toEqual([]);
    expect(nextStatuses("inventado")).toEqual([]);
  });

  it("valida lo que llega del formulario", () => {
    expect(parseWorkOrder(form({ title: "x", priority: "media" }))).toHaveProperty("error");
    expect(parseWorkOrder(form({ title: "Imprimir pack", priority: "urgente" }))).toHaveProperty("error");
    expect(parseWorkOrder(form({ title: "Imprimir pack", priority: "alta", order_id: "1;x" }))).toHaveProperty("error");
    expect(parseWorkOrder(form({ title: "Imprimir pack", priority: "alta" }))).toEqual({
      value: { title: "Imprimir pack", priority: "alta", order_id: null, notes: null },
    });
  });
});
