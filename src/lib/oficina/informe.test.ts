import { describe, expect, it } from "vitest";
import { informe } from "./informe";

describe("informe de trabajo", () => {
  it("separa hoy, semana y mes en hora argentina, y cuenta lo que espera", () => {
    const ahora = new Date("2026-12-31T15:00:00Z");
    const t = (finished_at: string, status = "hecho") => ({ role: "ventas", status, finished_at });
    expect(informe([t("2026-12-31T04:00:00Z"), t("2026-12-31T02:00:00Z"), t("2026-12-10T12:00:00Z"), t("2026-12-31T12:00:00Z", "falta_dato")], ahora))
      .toEqual([{ role: "ventas", hechas: [1, 2, 3], pendientes: 1 }]);
  });
  it("sin trabajo no inventa filas", () => expect(informe([], new Date())).toEqual([]));
});
