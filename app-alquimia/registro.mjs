// Generado por el instalador: módulos elegidos y sus núcleos.
import { MODULOS } from "./modulos.mjs";
import * as n0 from "../modulos/src/equipo/agents.mjs";
import * as n1 from "../modulos/src/equipo/mail-triage.mjs";
import * as n2 from "../modulos/src/erp/money.ts";
import * as n3 from "../modulos/src/equipo/orders.mjs";

export const nucleo = { "agents": n0, "mail-triage": n1, "money": n2, "orders": n3 };
const instalados = ["profesionales","ordenes","crm","caja"];
export const modulos = MODULOS.filter((m) => instalados.includes(m.id));
