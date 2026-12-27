import { describe, expect, it } from "vitest";
import { autorizar, nivelDe } from "./autonomia";
import { EQUIPO, ROLES } from "./equipo";
import { avisoDeConsumo, claveDeTema, convocar, estadoDe, reunir, revisar, type Foto } from "./revision";

const cero: Foto = {
  medido_en: "2026-12-27T00:00:00Z", sin_responder: 0, esperan_persona: 0, seguimientos_vencidos: 0, pagados_sin_entrega: 0, pedidos_sin_pagar: 0,
  ventas_30d: 0, cobrado_30d: 0, devueltos_30d: 0, consultas_30d: 0, mensajes_30d: 0, digitales_activos: 1, activos_sin_archivo: 0, activos_sin_derechos: 0,
  activos_sin_imagen: 0, activos_sin_descripcion: 0, inventario_total: 1, inventario_sin_derechos: 0, inventario_sin_precio: 0, administradores: 1, base_mb: 20,
};

describe("autonomía", () => {
  it("nadie ejecuta lo prohibido, ni siquiera con aprobación", () => {
    const ok = { origen: "base", estado: "approved", aprobadaPor: "diego" } as const;
    for (const quien of ["mente", ...ROLES]) for (const a of ["precio.cambiar", "secreto.leer", "permiso.ampliar", "venta.borrar", "inventada", "toString"]) {
      expect(autorizar(quien, a, ok).permitido).toBe(false);
    }
    expect(nivelDe("inventada")).toBe(5);
  });
  it("lo sensible necesita una aprobación guardada con responsable", () => {
    expect(autorizar("ventas", "mensaje.enviar").motivo).toBe("requiere_aprobacion");
    expect(autorizar("ventas", "mensaje.enviar", { origen: "base", estado: "pending_approval", aprobadaPor: "x" }).permitido).toBe(false);
    expect(autorizar("ventas", "mensaje.enviar", { origen: "base", estado: "approved", aprobadaPor: null }).permitido).toBe(false);
    expect(autorizar("ventas", "mensaje.enviar", { origen: "base", estado: "approved", aprobadaPor: "diego" }).permitido).toBe(true);
  });
  it("cada uno usa solo lo asignado", () => {
    expect(autorizar("finanzas", "borrador.preparar").motivo).toBe("no_asignada");
    expect(autorizar("finanzas", "reunion.convocar").permitido).toBe(false);
    expect(autorizar("mente", "reunion.convocar").permitido).toBe(true);
    expect(autorizar("extraño", "datos.leer").permitido).toBe(false);
    for (const r of ROLES) expect(EQUIPO[r].acciones.every((a) => nivelDe(a) <= 3)).toBe(true);
  });
});

describe("revisión", () => {
  it("sin problemas no inventa hallazgos", () => expect(revisar(cero, [])).toEqual([]));
  it("ordena por prioridad y conserva la evidencia", () => {
    const h = revisar({ ...cero, pagados_sin_entrega: 1, pedidos_sin_pagar: 2, activos_sin_descripcion: 1 }, []);
    expect(h.map((x) => x.clave)).toEqual(["pagados_sin_entrega", "pedidos_sin_pagar", "activos_sin_descripcion"]);
    expect(h[0].diagnostico).toBe("1 pago acreditado todavía no tiene su entrega.");
    expect(h.every((x) => x.evidencia && x.accion && x.riesgo)).toBe(true);
  });
  it("solo reclama conexiones que faltan, no las apagadas a propósito", () => {
    const c = { nombre: "X", detalle: "d", responsable: "ventas" } as const;
    expect(revisar(cero, [{ ...c, id: "a", estado: "apagada" }, { ...c, id: "b", estado: "falta" }]).map((x) => x.clave)).toEqual(["conexion_b"]);
  });
  it("avisa el consumo en 50, 70, 85 y 95 %", () => {
    expect([49, 50, 70, 85, 95].map((u) => avisoDeConsumo(u, 100).nivel)).toEqual(["normal", "aviso", "alto", "critico", "freno"]);
  });
  it("el estado sale de datos guardados", () => {
    const d = { hayDatos: true, hallazgos: [], ordenes: [], formacionPendiente: 0 };
    expect(estadoDe("ventas", { ...d, hayDatos: false })).toBe("desconocido");
    expect(estadoDe("ventas", d)).toBe("disponible");
    expect(estadoDe("ventas", { ...d, ordenes: [{ rol: "ventas", estado: "pending_approval" }] })).toBe("esperando_aprobacion");
    expect(estadoDe("ventas", { ...d, ordenes: [{ rol: "finanzas", estado: "running" }], formacionPendiente: 1 })).toBe("en_formacion");
  });
});

describe("reuniones", () => {
  it("convoca según el tema y siempre a más de uno", () => {
    expect(convocar("Campaña de lanzamiento del pack")).toEqual(["estrategia", "publicidad"]);
    expect(convocar("algo general").length).toBeGreaterThanOrEqual(2);
  });
  it("cada uno aporta una vez y sin hallazgos queda sin resultado", () => {
    const h = revisar({ ...cero, sin_responder: 3 }, []);
    const r = reunir(["ventas", "ventas", "finanzas"], h);
    expect(r.aportes.map((a) => [a.rol, a.hallazgos.length])).toEqual([["ventas", 1], ["finanzas", 0]]);
    expect(r.estado).toBe("concluida");
    expect(reunir(["finanzas", "redes"], h).estado).toBe("sin_resultado");
  });
  it("reconoce el mismo tema escrito distinto", () => expect(claveDeTema("¿Precio del Pack?")).toBe(claveDeTema("precio  del pack")));
});
