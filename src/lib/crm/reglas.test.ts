import { describe, expect, it } from "vitest";
import { cambioManualPermitido, dentroDeVentana, horasDeVentana, nombreContacto, terminoBusqueda } from "@/lib/crm/reglas";

describe("reglas del CRM", () => {
  it("no permite inventar pedidos, pagos ni entregas a mano", () => {
    expect(cambioManualPermitido("consulta", "interesado", false)).toBe(true);
    expect(cambioManualPermitido("perdida", "consulta", false)).toBe(true);
    for (const e of ["pedido", "pagado", "entregado", "otra"]) expect(cambioManualPermitido("consulta", e, false)).toBe(false);
    expect(cambioManualPermitido("pagado", "perdida", true)).toBe(false);
  });

  it("solo permite responder dentro de las 24 horas", () => {
    const ahora = Date.parse("2026-12-27T12:00:00Z");
    expect(dentroDeVentana("2026-12-26T12:00:01Z", ahora)).toBe(true);
    expect(dentroDeVentana("2026-12-26T12:00:00Z", ahora)).toBe(false);
    expect(dentroDeVentana(null, ahora)).toBe(false);
    expect(dentroDeVentana("x", ahora)).toBe(false);
  });

  it("informa las horas que quedan de la ventana", () => {
    const ahora = Date.parse("2026-12-27T12:00:00Z");
    expect(horasDeVentana("2026-12-27T11:00:00Z", ahora)).toBe(23);
    expect(horasDeVentana("2026-12-26T12:30:00Z", ahora)).toBe(0);
    expect(horasDeVentana("2026-12-26T11:00:00Z", ahora)).toBe(0);
  });

  it("limpia la búsqueda para que no altere el filtro", () => {
    expect(terminoBusqueda("ana),id.eq.(1%")).toBe("anaid.eq.1");
    expect(terminoBusqueda(" José +54 9 ")).toBe("José +54 9");
  });

  it("identifica a quien todavía no dio su nombre", () => {
    expect(nombreContacto({ full_name: " ", phone: "+549" })).toBe("+549");
    expect(nombreContacto({ source: "facebook_messenger" })).toBe("Contacto de Facebook");
  });
});
