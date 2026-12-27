import { describe, expect, it } from "vitest";
import { informeDiario } from "./informe";

describe("informeDiario", () => {
  it("agrupa por día de Mendoza y solo cobra lo pagado", () => {
    const [hoy, ayer] = informeDiario({
      conversaciones: [{ created_at: "2026-12-27T02:00:00Z" }],
      mensajes: [{ created_at: "2026-12-27T12:00:00Z" }],
      pedidos: [
        { created_at: "2026-12-27T12:00:00Z", status: "paid", total: 100 },
        { created_at: "2026-12-27T13:00:00Z", status: "pending", total: 500 },
      ],
    }, 2, new Date("2026-12-27T15:00:00Z"));
    expect(hoy).toMatchObject({ dia: "2026-12-27", mensajes: 1, pedidos: 2, pagados: 1, cobrado: 100, consultas: 0 });
    expect(ayer).toMatchObject({ dia: "2026-12-26", consultas: 1 });
  });
});
