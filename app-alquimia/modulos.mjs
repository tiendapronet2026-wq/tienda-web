// Contrato de cada módulo funcional: versión, núcleos que usa, permisos, tablas, pantallas, acciones y rutas públicas.
// Las dependencias y el origen de cada módulo están en ../modulos/catalogo.json.
// Campo: [nombre, etiqueta, tipo, {req, auto (lo calcula el módulo), oculto, opciones}].
import { Rechazo } from "./app.mjs";

const si = (cond, mensaje) => { if (!cond) throw new Rechazo(mensaje); };
const hoy = () => new Date().toISOString();
const agentes = (n) => Object.keys(n.agents.AGENTS);
const PRIORIDAD = ["alta", "media", "baja"];
const AUTO = { auto: true };
const OCULTO = { auto: true, oculto: true };

export const MODULOS = [
  {
    id: "profesionales", version: "1.0.0", titulo: "Cerebros y profesionales", nucleos: ["agents"], editar: ["admin"],
    tablas: [{ id: "cerebros", titulo: "Cerebros", campos: [["nombre", "Nombre", "texto", { req: true }], ["mision", "Misión", "largo"], ["estado", "Estado", "opcion", { req: true, opciones: ["borrador", "activo", "suspendido"] }]] }],
    panel: async ({ nucleo }) => Object.values(nucleo.agents.AGENTS).map((a) => [`${a.name} — ${a.role}`, `${a.tools.length} herramientas`]),
  },
  {
    id: "proyectos", version: "1.0.0", titulo: "Proyectos", nucleos: ["agents", "projects"],
    tablas: [{
      id: "proyectos", titulo: "Proyectos", sinEdicion: true,
      campos: [["objetivo", "Objetivo", "texto", { req: true }], ["agente", "Profesional responsable", "opcion", { req: true, opciones: agentes }], ["tareas", "Tareas (una por línea)", "largo", { req: true }], ["estado", "Estado", "texto", AUTO], ["avance", "Avance", "texto", AUTO], ["datos", "Datos", "largo", OCULTO]],
      validar: (d, { nucleo }) => {
        const tasks = d.tareas.split("\n").map((t) => t.trim()).filter(Boolean).map((title, i) => ({ id: `t${i + 1}`, agent: d.agente, title }));
        const r = nucleo.projects.createProject({ goal: d.objetivo, owner: d.agente, tasks });
        si(r.ok, `No se puede crear: ${r.reason}.`);
        return { ...d, estado: r.project.state, avance: `0 de ${tasks.length}`, datos: JSON.stringify(r.project) };
      },
      acciones: [{
        id: "completar", titulo: "Completar la siguiente tarea", pedir: [["evidencia", "Evidencia", "texto", { req: true }]],
        ejecutar: (f, d, { nucleo }) => {
          const p = JSON.parse(f.datos);
          const [t] = nucleo.projects.nextTasks(p);
          si(t, "No quedan tareas listas.");
          const r = nucleo.projects.completeTask(p, t.id, { summary: d.evidencia, items: [d.evidencia] });
          si(r.ok, `No se pudo completar: ${r.reason}.`);
          const hechas = r.project.tasks.filter((x) => x.state === "done").length;
          return { estado: r.project.state, avance: `${hechas} de ${r.project.tasks.length}`, datos: JSON.stringify(r.project) };
        },
      }],
    }],
  },
  {
    id: "ordenes", version: "1.0.0", titulo: "Órdenes de trabajo", nucleos: ["orders"],
    tablas: [{
      id: "ordenes", titulo: "Órdenes",
      campos: [["pedido", "Pedido", "largo", { req: true }], ["tipo", "Tipo", "texto", AUTO], ["agente", "Asignado a", "texto", AUTO], ["prioridad", "Prioridad", "texto", AUTO], ["estado", "Estado", "texto", AUTO]],
      validar: (d, { nucleo }, previa) => {
        const c = nucleo.orders.classifyOrder(d.pedido);
        return { ...d, tipo: c.kind, agente: c.agents.join(", "), prioridad: c.priority, estado: previa?.estado ?? "pendiente_aprobacion" };
      },
      acciones: [
        { id: "aprobar", titulo: "Aprobar", roles: ["admin"], ejecutar: (f) => { si(f.estado === "pendiente_aprobacion", "La orden no está pendiente."); return { estado: "aprobada" }; } },
        { id: "completar", titulo: "Marcar completada", ejecutar: (f) => { si(f.estado === "aprobada", "Primero tiene que aprobarse."); return { estado: "completada" }; } },
      ],
    }],
  },
  {
    id: "biblioteca", version: "1.0.0", titulo: "Biblioteca", nucleos: ["library"],
    tablas: [{
      id: "documentos", titulo: "Documentos", visible: (f, { usuario }) => f.visibilidad !== "admin" || usuario.rol === "admin",
      campos: [["titulo", "Título", "texto", { req: true }], ["contenido", "Contenido", "largo", { req: true }], ["visibilidad", "Quién lo ve", "opcion", { req: true, opciones: ["staff", "admin"] }], ["verificacion", "Verificación", "opcion", { req: true, opciones: (n) => [...n.library.VERIFICATION] }]],
      validar: (d, { nucleo }) => {
        si(!nucleo.library.hasSecret(`${d.titulo}\n${d.contenido}`), "Parece contener un secreto: no se guarda.");
        return { ...d, contenido: nucleo.library.sanitizeUntrusted(d.contenido, 20000).text };
      },
    }],
  },
  {
    id: "memoria", version: "1.0.0", titulo: "Memoria", nucleos: ["memory-model", "library", "agents"],
    tablas: [{
      id: "recuerdos", titulo: "Recuerdos",
      campos: [["agente", "Profesional", "opcion", { req: true, opciones: agentes }], ["dimension", "Dimensión", "opcion", { req: true, opciones: (n) => [...n["memory-model"].DIMENSION_IDS] }], ["texto", "Texto", "largo", { req: true }]],
      validar: (d, { nucleo }) => { si(!nucleo.library.hasSecret(d.texto), "Parece contener un secreto: no se guarda."); return d; },
    }],
    panel: async ({ db, nucleo }) => {
      const r = await db.all("SELECT dimension, COUNT(*) AS n FROM recuerdos GROUP BY dimension");
      return nucleo["memory-model"].DIMENSION_IDS.map((d) => [d, r.find((x) => x.dimension === d)?.n ?? 0]);
    },
  },
  {
    id: "consumo", version: "1.0.0", titulo: "Consumo y límites", nucleos: ["resource-guard"],
    tablas: [{
      id: "recursos", titulo: "Recursos",
      campos: [["nombre", "Recurso", "texto", { req: true }], ["usado", "Usado", "numero", { req: true }], ["limite", "Límite", "numero", { req: true }], ["nivel", "Nivel", "texto", AUTO]],
      validar: (d, { nucleo }) => {
        si(d.limite > 0 && d.usado >= 0, "El límite debe ser mayor que cero.");
        return { ...d, nivel: String(nucleo["resource-guard"].levelFor((d.usado / d.limite) * 100)) };
      },
    }],
  },
  {
    id: "universidad", version: "1.0.0", titulo: "Universidad", nucleos: ["university", "agents"],
    tablas: [
      {
        id: "competencias", titulo: "Competencias",
        campos: [["agente", "Profesional", "opcion", { req: true, opciones: agentes }], ["programa", "Programa (un ejercicio por línea)", "largo", { req: true }], ["evaluacion", "Evaluación final", "texto"], ["nivel", "Nivel", "texto", AUTO]],
        validar: (d, _ctx, previa) => ({ ...d, nivel: previa?.nivel ?? "inicial" }),
      },
      {
        id: "intentos", titulo: "Entregas y evaluaciones", sinEdicion: true,
        campos: [["competencia", "N.º de competencia", "numero", { req: true }], ["item_text", "Ejercicio entregado", "texto", { req: true }], ["kind", "Clase", "opcion", { req: true, opciones: (n) => [...n.university.KINDS] }], ["verdict", "Resultado", "texto", AUTO], ["submitted_by", "Entregado por", "texto", AUTO], ["reviewed_by", "Revisado por", "texto", AUTO], ["reviewed_at", "Fecha de revisión", "texto", AUTO]],
        validar: async (d, { db, usuario }) => {
          si((await db.all("SELECT 1 FROM competencias WHERE id = ?", [d.competencia])).length, "Esa competencia no existe.");
          return { ...d, verdict: "pendiente", submitted_by: usuario.correo, reviewed_by: null, reviewed_at: null };
        },
        acciones: ["aprobado", "rechazado"].map((veredicto) => ({
          id: veredicto, titulo: veredicto === "aprobado" ? "Aprobar" : "Rechazar", roles: ["admin", "operador"],
          ejecutar: async (f, _d, { db, nucleo, usuario }) => {
            si(f.submitted_by !== usuario.correo, "Nadie evalúa su propia entrega.");
            si(f.verdict === "pendiente", "Ya fue evaluada.");
            const cambio = { verdict: veredicto, reviewed_by: usuario.correo, reviewed_at: hoy() };
            const [c] = await db.all("SELECT * FROM competencias WHERE id = ?", [f.competencia]);
            const intentos = (await db.all("SELECT * FROM intentos WHERE competencia = ?", [f.competencia])).map((x) => (x.id === f.id ? { ...x, ...cambio } : x));
            const program = { exercises: c.programa.split("\n").map((x) => x.trim()).filter(Boolean), evaluation: c.evaluacion || undefined };
            await db.run("UPDATE competencias SET nivel = ? WHERE id = ?", [nucleo.university.competencyLevel({ program, attempts: intentos }).level, c.id]);
            return cambio;
          },
        })),
      },
    ],
  },
  {
    id: "reuniones", version: "1.0.0", titulo: "Reuniones", nucleos: ["meetings", "agents"],
    tablas: [{
      id: "reuniones", titulo: "Reuniones", sinEdicion: true,
      campos: [["motivo", "Motivo", "texto", { req: true }], ["objetivo", "Objetivo", "texto", { req: true }], ["invitados", "Invitados (ids separados por coma; vacío = según el tema)", "texto"], ["estado", "Estado", "texto", AUTO], ["resolucion", "Resolución", "largo", AUTO], ["datos", "Datos", "largo", OCULTO]],
      validar: (d, { nucleo }) => {
        const participants = (d.invitados ?? "").split(",").map((x) => x.trim()).filter(Boolean);
        const r = nucleo.meetings.convene({ reason: d.motivo, objective: d.objetivo, participants });
        si(r.ok, `No se puede convocar: ${r.reason}.`);
        return { ...d, invitados: r.meeting.participants.join(", "), estado: r.meeting.status, resolucion: null, datos: JSON.stringify(r.meeting) };
      },
      acciones: [
        {
          id: "aportar", titulo: "Registrar aporte",
          pedir: [["profesional", "Profesional", "opcion", { req: true, opciones: agentes }], ["diagnostico", "Diagnóstico (30 letras o más)", "largo", { req: true }], ["hecho", "Hecho comprobado", "texto", { req: true }], ["fuente", "Fuente", "texto", { req: true }], ["propuesta", "Propuesta (20 letras o más)", "texto", { req: true }], ["accion", "Acción concreta", "texto", { req: true }], ["prioridad", "Prioridad", "opcion", { req: true, opciones: PRIORIDAD }], ["riesgo", "Riesgo", "opcion", { req: true, opciones: ["bajo", "medio", "alto"] }], ["nota", "Nota del riesgo", "texto", { req: true }]],
          ejecutar: (f, d, { nucleo }) => {
            const hallazgo = { diagnosis: d.diagnostico, evidence: [{ source: d.fuente, fact: d.hecho, observed_at: hoy() }], proposal: d.propuesta, action: d.accion, owner: d.profesional, priority: d.prioridad, risk: { level: d.riesgo, note: d.nota } };
            const r = nucleo.meetings.addContribution(JSON.parse(f.datos), d.profesional, { findings: [hallazgo] });
            si(r.ok, `No se registró: ${r.reason}${r.field ? ` (${r.field})` : ""}.`);
            return { datos: JSON.stringify(r.meeting) };
          },
        },
        {
          id: "concluir", titulo: "Concluir", ejecutar: (f, _d, { nucleo }) => {
            const r = nucleo.meetings.conclude(JSON.parse(f.datos));
            si(r.ok, `No se puede concluir: ${r.reason}${r.missing ? ` (${r.missing.join(", ")})` : ""}.`);
            const tareas = r.meeting.tasks.map((t) => `${t.agent}: ${t.title}`).join("\n");
            return { estado: r.meeting.status, resolucion: [r.meeting.resolution, tareas].filter(Boolean).join("\n"), datos: JSON.stringify(r.meeting) };
          },
        },
      ],
    }],
  },
  {
    id: "decisiones", version: "1.0.0", titulo: "Mesa de decisiones", nucleos: ["agents"],
    tablas: [{
      id: "decisiones", titulo: "Propuestas",
      campos: [["agente", "Propone", "opcion", { req: true, opciones: agentes }], ["titulo", "Título", "texto", { req: true }], ["beneficio", "Beneficio", "texto", { req: true }], ["prioridad", "Prioridad", "opcion", { req: true, opciones: PRIORIDAD }], ["hecho", "Hecho que la motiva", "texto", { req: true }], ["fuente", "Fuente", "texto", { req: true }], ["estado", "Estado", "texto", AUTO], ["decidido_por", "Decidido por", "texto", AUTO]],
      validar: (d, _ctx, previa) => {
        si(d.titulo.length >= 8 && d.beneficio.length >= 8 && d.hecho.length >= 5, "Título y beneficio: 8 letras o más; hecho: 5 o más.");
        si(!previa || previa.estado === "propuesta", "Una decisión tomada no se edita.");
        return { ...d, estado: "propuesta", decidido_por: null };
      },
      acciones: ["aprobada", "rechazada"].map((estado) => ({
        id: estado, titulo: estado === "aprobada" ? "Aprobar" : "Rechazar", roles: ["admin"],
        ejecutar: (f, _d, { usuario }) => { si(f.estado === "propuesta", "Ya fue decidida."); return { estado, decidido_por: usuario.correo }; },
      })),
    }],
  },
  {
    id: "oficina", version: "1.0.0", titulo: "Oficina digital", requiere: ["ordenes"], nucleos: ["agents"],
    // Solo muestra trabajo registrado: no simula actividad en vivo.
    panel: async ({ db, nucleo }) => {
      const abiertas = await db.all("SELECT agente, estado FROM ordenes WHERE estado <> 'completada'");
      return Object.entries(nucleo.agents.AGENTS).map(([id, a]) => {
        const suyas = abiertas.filter((o) => o.agente.split(", ").includes(id));
        const aprobadas = suyas.filter((o) => o.estado === "aprobada").length;
        return [`${a.name} — ${a.role}`, `${suyas.length - aprobadas} órdenes por aprobar, ${aprobadas} aprobadas sin completar`];
      });
    },
  },
  {
    id: "crm", version: "1.0.0", titulo: "CRM", nucleos: ["mail-triage"],
    tablas: [
      { id: "contactos", titulo: "Contactos", campos: [["nombre", "Nombre", "texto", { req: true }], ["telefono", "Teléfono", "texto"], ["correo", "Correo", "texto"], ["etapa", "Etapa", "opcion", { req: true, opciones: ["nuevo", "contactado", "presupuestado", "cliente", "perdido"] }], ["nota", "Nota", "largo"]] },
      {
        id: "consultas", titulo: "Consultas",
        campos: [["remitente", "Quién consulta (correo o teléfono)", "texto", { req: true }], ["asunto", "Asunto", "texto", { req: true }], ["texto", "Mensaje", "largo"], ["categoria", "Categoría", "texto", AUTO], ["prioridad", "Prioridad", "texto", AUTO], ["responsable", "Responsable", "texto", AUTO]],
        validar: (d, { nucleo }) => {
          const r = nucleo["mail-triage"].classifyMail({ from: d.remitente, subject: d.asunto, snippet: d.texto ?? "", date: hoy() });
          return { ...d, categoria: r.category, prioridad: r.priority, responsable: r.owner };
        },
      },
    ],
  },
  {
    id: "caja", version: "1.0.0", titulo: "Caja y cobranzas", nucleos: ["money"],
    tablas: [{
      id: "movimientos", titulo: "Movimientos",
      campos: [["concepto", "Concepto", "texto", { req: true }], ["tipo", "Tipo", "opcion", { req: true, opciones: ["ingreso", "egreso"] }], ["importe", "Importe", "dinero", { req: true }], ["recargo", "Recargo %", "numero"], ["total", "Total", "dinero", AUTO]],
      validar: (d) => {
        si(d.importe > 0 && (d.recargo ?? 0) >= 0 && (d.recargo ?? 0) <= 100, "Importe o recargo no válidos.");
        return { ...d, total: d.importe + Math.round((d.importe * (d.recargo ?? 0)) / 100) };
      },
    }],
    panel: async ({ db }) => {
      const [r] = await db.all("SELECT COALESCE(SUM(CASE WHEN tipo='ingreso' THEN total ELSE 0 END),0) AS i, COALESCE(SUM(CASE WHEN tipo='egreso' THEN total ELSE 0 END),0) AS e FROM movimientos");
      const f = (c) => (c / 100).toLocaleString("es-AR", { minimumFractionDigits: 2 });
      return [["Ingresos", f(r.i)], ["Egresos", f(r.e)], ["Saldo", f(r.i - r.e)]];
    },
  },
  {
    id: "finanzas", version: "1.0.0", titulo: "Finanzas", nucleos: ["finance", "money"], ver: ["admin"],
    tablas: [{ id: "ventas", titulo: "Ventas", campos: [["concepto", "Concepto", "texto", { req: true }], ["total", "Total", "dinero", { req: true }], ["fecha", "Fecha", "fecha", { req: true }]] }],
    panel: async ({ db, nucleo }) => {
      const s = nucleo.finance.salesSummary((await db.all("SELECT total AS total_cents FROM ventas")));
      const f = (c) => (c === null ? "—" : (c / 100).toLocaleString("es-AR", { minimumFractionDigits: 2 }));
      return [["Ventas", s.count], ["Total", f(s.total_cents)], ["Promedio", f(s.average_cents)]];
    },
  },
  {
    id: "facturacion", version: "1.0.0", titulo: "Facturación (borradores)", nucleos: ["money"], editar: ["admin", "operador"],
    tablas: [{
      id: "comprobantes", titulo: "Borradores de comprobante",
      campos: [["cliente", "Cliente", "texto", { req: true }], ["detalle", "Detalle", "texto", { req: true }], ["cantidad", "Cantidad", "numero", { req: true }], ["precio", "Precio unitario", "dinero", { req: true }], ["total", "Total", "dinero", AUTO], ["estado", "Estado", "texto", AUTO]],
      validar: (d, { nucleo }) => {
        si(d.cantidad > 0 && d.precio > 0, "Cantidad y precio deben ser mayores que cero.");
        return { ...d, total: nucleo.money.lineTotal(Math.round(d.cantidad * 1000), d.precio, 0), estado: "borrador sin valor fiscal" };
      },
    }],
  },
  {
    id: "whatsapp", version: "1.0.0", titulo: "WhatsApp (recepción)", nucleos: ["wa-signature"], env: ["WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"],
    tablas: [{ id: "mensajes", titulo: "Mensajes recibidos", editar: [], campos: [["de", "De", "texto"], ["texto", "Texto", "largo"], ["mensaje_id", "Identificador", "texto", OCULTO]] }],
    publicas: {
      "GET /webhook/whatsapp": ({ env, url }) => {
        const ok = env.WHATSAPP_VERIFY_TOKEN && url.searchParams.get("hub.verify_token") === env.WHATSAPP_VERIFY_TOKEN;
        return new Response(ok ? (url.searchParams.get("hub.challenge") ?? "") : "prohibido", { status: ok ? 200 : 403 });
      },
      "POST /webhook/whatsapp": async ({ env, nucleo, db }, request) => {
        const cuerpo = await request.text();
        if (cuerpo.length > 100000 || !(await nucleo["wa-signature"].verifySignature(env.WHATSAPP_APP_SECRET, cuerpo, request.headers.get("x-hub-signature-256")))) return new Response("firma no válida", { status: 401 });
        for (const m of nucleo["wa-signature"].parseWhatsApp(JSON.parse(cuerpo))) {
          if (!(await db.all("SELECT 1 FROM mensajes WHERE mensaje_id = ?", [m.id])).length) await db.run("INSERT INTO mensajes (creado_por, de, texto, mensaje_id) VALUES ('whatsapp', ?, ?, ?)", [m.from, m.body, m.id]);
        }
        return new Response("ok");
      },
    },
  },
  {
    id: "agenda", version: "1.0.0", titulo: "Agenda", nucleos: ["ical"],
    tablas: [{
      id: "turnos", titulo: "Reservas y turnos",
      campos: [["titulo", "Título", "texto", { req: true }], ["recurso", "Recurso (sala, persona, unidad)", "texto", { req: true }], ["desde", "Desde", "fecha", { req: true }], ["hasta", "Hasta (no incluido)", "fecha", { req: true }]],
      validar: async (d, { db, nucleo }, previa) => {
        si(d.hasta > d.desde, "La fecha final debe ser posterior.");
        const otros = await db.all("SELECT desde AS starts_on, hasta AS ends_on FROM turnos WHERE recurso = ? AND id <> ?", [d.recurso, previa?.id ?? 0]);
        si(!nucleo.ical.clashes({ starts_on: d.desde, ends_on: d.hasta }, otros), "Ese recurso ya está ocupado en esas fechas.");
        return d;
      },
    }],
  },
  {
    id: "conexiones", version: "1.0.0", titulo: "Conexiones", nucleos: ["accounts", "agents"], editar: ["admin"],
    tablas: [{
      id: "conexiones", titulo: "Cuentas conectadas",
      campos: [["nombre", "Nombre interno", "texto", { req: true }], ["plataforma", "Plataforma", "opcion", { req: true, opciones: (n) => Object.keys(n.accounts.PLATFORMS) }], ["cuenta", "Identificador de la cuenta (nunca claves)", "texto", { req: true }], ["estado", "Estado", "texto", AUTO]],
      validar: (d, { nucleo, config }) => {
        const r = nucleo.accounts.registerConnection({ internal_id: d.nombre, platform: d.plataforma, provider_account_id: d.cuenta, company: config.nombre, brand: config.nombre, branches: ["principal"], agents: [], permissions: [] });
        si(r.ok, `No se registró: ${r.reason}.`);
        return { ...d, estado: nucleo.accounts.effectiveState(r.connection) };
      },
    }],
  },
  {
    id: "web", version: "1.0.0", titulo: "Web comercial", requiere: ["crm"], nucleos: [],
    tablas: [{ id: "servicios", titulo: "Servicios publicados", campos: [["titulo", "Título", "texto", { req: true }], ["descripcion", "Descripción", "largo", { req: true }]] }],
    publicas: {
      "GET /": async ({ db, config, url }, _r, { html, pagina, formulario, esc }) => {
        const servicios = await db.all("SELECT titulo, descripcion FROM servicios ORDER BY id");
        const lista = servicios.map((s) => `<h2>${esc(s.titulo)}</h2><p>${esc(s.descripcion)}</p>`).join("");
        const gracias = url.searchParams.has("enviado") ? '<p class="aviso" role="status">Recibimos su consulta.</p>' : "";
        return html(pagina(config.nombre, `${gracias}<p>${esc(config.lema ?? "")}</p>${lista}<h2>Contacto</h2>${formulario("/contacto", [["remitente", "Su correo o teléfono", "texto", { req: true }], ["asunto", "Asunto", "texto", { req: true }], ["texto", "Mensaje", "largo"]], "Enviar")}<p><a href="/ingresar">Ingresar</a></p>`));
      },
      "POST /contacto": async ({ db, url }, request, { json, ir, guardar }) => {
        const origen = request.headers.get("origin");
        if (origen && origen !== url.origin) return json({ error: "Origen no permitido." }, 403);
        // Freno simple a envíos masivos.
        const [{ n }] = await db.all("SELECT COUNT(*) AS n FROM consultas WHERE creado_por = 'público' AND creado > datetime('now', '-1 hour')");
        if (n >= 30) return json({ error: "Demasiadas consultas; intente más tarde." }, 429);
        await guardar("crm", "consultas", Object.fromEntries(new URLSearchParams((await request.text()).slice(0, 5000))));
        return ir("/?enviado");
      },
    },
  },
  {
    id: "seguridad", version: "1.0.0", titulo: "Seguridad y auditoría", nucleos: [], ver: ["admin"],
    panel: async ({ db }) => (await db.all("SELECT en, usuario, accion, tabla, fila FROM _auditoria ORDER BY id DESC LIMIT 100")).map((a) => [`${a.en} · ${a.usuario}`, `${a.accion} ${a.tabla} ${a.fila ?? ""}`]),
  },
];
