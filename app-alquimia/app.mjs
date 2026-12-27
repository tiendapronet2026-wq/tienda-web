// Aplicación base Alquimia: sesión, roles, pantallas, API, migraciones y auditoría comunes a todos los módulos.
// Sin dependencias. Corre en Node (server.mjs) y en Cloudflare Workers con D1 (worker.mjs).
const ROLES = ["admin", "operador", "lectura"];
const EDITAN = ["admin", "operador"];
const SESION_MS = 7 * 86400000;
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const azar = (n = 32) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function clave(password, sal) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(sal), iterations: 100000 }, base, 256));
}

export class Rechazo extends Error {}

const SQL_TIPO = { numero: "REAL", dinero: "INTEGER", si: "INTEGER" };

/** Crea tablas y agrega columnas nuevas. Nunca borra ni renombra: actualizar un módulo no destruye datos. */
async function migrar(db, modulos) {
  await db.run("CREATE TABLE IF NOT EXISTS _migraciones (id INTEGER PRIMARY KEY, modulo TEXT, version TEXT, sentencia TEXT, aplicada TEXT DEFAULT CURRENT_TIMESTAMP)");
  await db.run("CREATE TABLE IF NOT EXISTS _usuarios (id INTEGER PRIMARY KEY, correo TEXT UNIQUE, sal TEXT, huella TEXT, rol TEXT)");
  await db.run("CREATE TABLE IF NOT EXISTS _sesiones (huella TEXT PRIMARY KEY, usuario INTEGER, vence INTEGER)");
  await db.run("CREATE TABLE IF NOT EXISTS _intentos (correo TEXT, en INTEGER)");
  await db.run("CREATE TABLE IF NOT EXISTS _auditoria (id INTEGER PRIMARY KEY, en TEXT DEFAULT CURRENT_TIMESTAMP, usuario TEXT, accion TEXT, tabla TEXT, fila INTEGER)");
  const aplicar = async (m, sentencia) => {
    await db.run(sentencia);
    await db.run("INSERT INTO _migraciones (modulo, version, sentencia) VALUES (?, ?, ?)", [m.id, m.version, sentencia]);
  };
  for (const m of modulos) for (const t of m.tablas ?? []) {
    const cols = (await db.all(`PRAGMA table_info(${t.id})`)).map((c) => c.name);
    const def = ([n, , tipo]) => `${n} ${SQL_TIPO[tipo] ?? "TEXT"}`;
    if (!cols.length) await aplicar(m, `CREATE TABLE ${t.id} (id INTEGER PRIMARY KEY AUTOINCREMENT, creado TEXT DEFAULT CURRENT_TIMESTAMP, creado_por TEXT, ${t.campos.map(def).join(", ")})`);
    else for (const c of t.campos) if (!cols.includes(c[0])) await aplicar(m, `ALTER TABLE ${t.id} ADD COLUMN ${def(c)}`);
  }
}

export function crearApp({ db, modulos, nucleo, config, env = {} }) {
  const color = /^#[0-9a-f]{3,8}$/i.test(config.color ?? "") ? config.color : "#1f4d8f";
  const nombre = String(config.nombre ?? "Proyecto").slice(0, 80);
  let listo = null;
  const preparar = () => (listo ??= migrar(db, modulos).catch((e) => { listo = null; throw e; }));

  const tablaDe = (mid, tid) => {
    const m = modulos.find((x) => x.id === mid);
    const t = m?.tablas?.find((x) => x.id === tid);
    return t ? { m, t } : null;
  };
  const puedeVer = (m, u) => (m.ver ?? ROLES).includes(u.rol);
  const puedeEditar = (m, t, u) => puedeVer(m, u) && (t.editar ?? m.editar ?? EDITAN).includes(u.rol);
  const filas = async (t, ctx) => {
    const r = await db.all(`SELECT * FROM ${t.id} ORDER BY id DESC LIMIT 500`);
    return t.visible ? r.filter((f) => t.visible(f, ctx)) : r;
  };
  const fila = async (t, id, ctx) => {
    const [f] = await db.all(`SELECT * FROM ${t.id} WHERE id = ?`, [id]);
    return f && (!t.visible || t.visible(f, ctx)) ? f : null;
  };
  const auditar = (u, accion, tabla, id) => db.run("INSERT INTO _auditoria (usuario, accion, tabla, fila) VALUES (?, ?, ?, ?)", [u?.correo ?? "público", accion, tabla, id ?? null]);
  const opciones = (extra) => (typeof extra.opciones === "function" ? extra.opciones(nucleo) : extra.opciones) ?? [];

  /** Convierte lo recibido según el contrato de campos; ignora todo lo que no esté declarado. */
  function leer(campos, entrada) {
    const d = {};
    for (const [n, etiqueta, tipo, extra = {}] of campos) {
      if (extra.auto) continue;
      let v = String(entrada[n] ?? "").trim().slice(0, tipo === "largo" ? 20000 : 500);
      if (!v) { if (extra.req) throw new Rechazo(`Falta: ${etiqueta}.`); d[n] = tipo === "si" ? 0 : null; continue; }
      if (tipo === "numero") { v = Number(v.replace(",", ".")); if (!Number.isFinite(v)) throw new Rechazo(`${etiqueta}: número no válido.`); }
      else if (tipo === "dinero") { v = nucleo.money.parseMoney(v); if (v === null) throw new Rechazo(`${etiqueta}: importe no válido.`); }
      else if (tipo === "fecha" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Rechazo(`${etiqueta}: fecha no válida.`);
      else if (tipo === "opcion" && !opciones(extra).includes(v)) throw new Rechazo(`${etiqueta}: opción no válida.`);
      else if (tipo === "si") v = 1;
      d[n] = v;
    }
    return d;
  }

  async function guardar(t, ctx, entrada, previa) {
    let d = leer(t.campos, entrada);
    if (t.validar) d = await t.validar(d, ctx, previa);
    const cols = Object.keys(d);
    if (previa) {
      await db.run(`UPDATE ${t.id} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, [...cols.map((c) => d[c]), previa.id]);
      await auditar(ctx.usuario, "editar", t.id, previa.id);
      return previa.id;
    }
    const { id } = await db.run(`INSERT INTO ${t.id} (creado_por, ${cols.join(", ")}) VALUES (?, ${cols.map(() => "?").join(", ")})`, [ctx.usuario?.correo ?? "público", ...cols.map((c) => d[c])]);
    await auditar(ctx.usuario, "crear", t.id, id);
    return id;
  }

  const enPesos = (v) => (v / 100).toLocaleString("es-AR", { minimumFractionDigits: 2 });
  const mostrar = ([, , tipo], v) => (v === null || v === undefined ? "" : tipo === "dinero" ? enPesos(v) : tipo === "si" ? (v ? "Sí" : "No") : String(v));
  const control = (campo, v) => {
    const [n, etiqueta, tipo, extra = {}] = campo;
    const req = extra.req ? " required" : "";
    const val = tipo === "dinero" && typeof v === "number" ? enPesos(v) : (v ?? "");
    const c = tipo === "largo" ? `<textarea name="${n}" rows="4"${req}>${esc(val)}</textarea>`
      : tipo === "opcion" ? `<select name="${n}"${req}><option value="">—</option>${opciones(extra).map((o) => `<option${o === val ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
      : tipo === "si" ? `<input type="checkbox" name="${n}" value="1"${v ? " checked" : ""}>`
      : `<input name="${n}" type="${tipo === "fecha" ? "date" : tipo === "clave" ? "password" : "text"}"${tipo === "numero" || tipo === "dinero" ? ' inputmode="decimal"' : ""}${tipo === "clave" ? ' minlength="10"' : ""} value="${esc(val)}"${req}>`;
    return `<label><span>${esc(etiqueta)}</span>${c}</label>`;
  };
  const formulario = (accion, campos, boton, valores = {}) =>
    `<form method="post" action="${accion}">${campos.filter((c) => !c[3]?.auto).map((c) => control(c, valores[c[0]])).join("")}<button>${esc(boton)}</button></form>`;

  function pagina(titulo, cuerpo, u) {
    const nav = u ? `<nav aria-label="Principal"><a href="/panel">Panel</a>${modulos.filter((m) => puedeVer(m, u) && (m.tablas?.length || m.panel)).map((m) => `<a href="/m/${m.id}">${esc(m.titulo)}</a>`).join("")}${u.rol === "admin" ? '<a href="/usuarios">Usuarios</a>' : ""}<form method="post" action="/salir"><button>Salir</button></form></nav>` : "";
    return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)} · ${esc(nombre)}</title>
<style>:root{--c:${color}}*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#f6f7f9;color:#16181d}header{background:var(--c);color:#fff;padding:12px 16px;font-weight:600}nav{display:flex;flex-wrap:wrap;gap:12px;padding:10px 16px;background:#fff;border-bottom:1px solid #dde}nav a{color:var(--c)}nav form{margin:0 0 0 auto}main{max-width:960px;margin:auto;padding:16px}form{display:grid;gap:10px;margin:0 0 20px}label{display:grid;gap:4px}input,select,textarea{font:inherit;padding:8px;border:1px solid #778;border-radius:6px;width:100%}input[type=checkbox]{width:auto}button{font:inherit;padding:8px 14px;border:0;border-radius:6px;background:var(--c);color:#fff;justify-self:start;cursor:pointer}.t{overflow-x:auto;background:#fff;border:1px solid #dde;border-radius:8px;margin-bottom:20px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px;border-bottom:1px solid #eef;vertical-align:top;white-space:pre-line}.aviso{padding:10px;background:#fff4d6;border-radius:6px}</style>
<header>${esc(nombre)}</header>${nav}<main><h1>${esc(titulo)}</h1>${cuerpo}</main></html>`;
  }
  const html = (body, status = 200, headers = {}) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", ...headers } });
  const ir = (a, headers = {}) => new Response(null, { status: 303, headers: { location: a, ...headers } });
  const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  const tabla = (encabezados, lineas) => `<div class="t"><table><tr>${encabezados.map((e) => `<th scope="col">${esc(e)}</th>`).join("")}</tr>${lineas.join("") || `<tr><td colspan="${encabezados.length}">Sin datos todavía.</td></tr>`}</table></div>`;

  async function usuarioDe(request) {
    const s = /(?:^|; )s=([0-9a-f]{64})/.exec(request.headers.get("cookie") ?? "")?.[1];
    if (!s) return null;
    const [u] = await db.all("SELECT u.id, u.correo, u.rol FROM _sesiones s JOIN _usuarios u ON u.id = s.usuario WHERE s.huella = ? AND s.vence > ?", [await sha(s), Date.now()]);
    return u ?? null;
  }
  async function sesion(u, url) {
    const s = azar();
    await db.run("DELETE FROM _sesiones WHERE vence < ?", [Date.now()]);
    await db.run("INSERT INTO _sesiones (huella, usuario, vence) VALUES (?, ?, ?)", [await sha(s), u, Date.now() + SESION_MS]);
    return ir("/panel", { "set-cookie": `s=${s}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESION_MS / 1000}${url.protocol === "https:" ? "; Secure" : ""}` });
  }
  async function crearUsuario(d, rol) {
    const correo = String(d.correo ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(correo) || String(d.password ?? "").length < 10 || !ROLES.includes(rol)) throw new Rechazo("Correo, rol o contraseña no válidos (mínimo 10 caracteres).");
    if ((await db.all("SELECT 1 FROM _usuarios WHERE correo = ?", [correo])).length) throw new Rechazo("Ese usuario ya existe.");
    const sal = azar(16);
    return (await db.run("INSERT INTO _usuarios (correo, sal, huella, rol) VALUES (?, ?, ?, ?)", [correo, sal, await clave(d.password, sal), rol])).id;
  }

  const CUENTA = [["correo", "Correo", "texto", { req: true }], ["password", "Contraseña (10 o más)", "clave", { req: true }]];
  const INGRESO = `<form method="post" action="/ingresar"><label><span>Correo</span><input name="correo" type="email" required autocomplete="username"></label><label><span>Contraseña</span><input name="password" type="password" required autocomplete="current-password"></label><button>Ingresar</button></form>`;

  async function responder(request) {
    await preparar();
    const url = new URL(request.url);
    const ruta = `${request.method} ${url.pathname}`;
    const ctx = { db, nucleo, config, env, url, usuario: null };
    const esPost = request.method === "POST";

    // Rutas públicas de los módulos (web y webhooks): cada una verifica lo suyo.
    const ayudas = { html, json, ir, pagina, formulario, esc, guardar: (mid, tid, d) => guardar(tablaDe(mid, tid).t, ctx, d) };
    for (const m of modulos) if (m.publicas?.[ruta]) return m.publicas[ruta](ctx, request, ayudas);

    const origen = request.headers.get("origin");
    if (esPost && origen && origen !== url.origin) return json({ error: "Origen no permitido." }, 403);
    const esApi = url.pathname.startsWith("/api/");
    let entrada = {};
    if (esPost) {
      const texto = await request.text();
      if (texto.length > 100000) return json({ error: "Pedido demasiado grande." }, 413);
      // La API exige JSON: un formulario de otro sitio no puede enviarlo.
      if (esApi && !(request.headers.get("content-type") ?? "").startsWith("application/json")) return json({ error: "Se espera JSON." }, 415);
      try { entrada = esApi ? JSON.parse(texto || "{}") : Object.fromEntries(new URLSearchParams(texto)); } catch { return json({ error: "Pedido no válido." }, 400); }
    }

    const [{ n: hayUsuarios }] = await db.all("SELECT COUNT(*) AS n FROM _usuarios");
    if (url.pathname === "/instalar") {
      if (hayUsuarios) return ir("/ingresar");
      if (esPost) {
        if (!env.SETUP_TOKEN || entrada.token !== env.SETUP_TOKEN) return html(pagina("Instalación", '<p class="aviso">Código de instalación incorrecto.</p>'), 403);
        return sesion(await crearUsuario(entrada, "admin"), url);
      }
      return html(pagina("Instalación", `<p>Cree la cuenta administradora. El código de instalación aparece en la consola del servidor o está en el secreto <code>SETUP_TOKEN</code>.</p>${formulario("/instalar", [["token", "Código de instalación", "texto", { req: true }], ...CUENTA], "Crear")}`));
    }
    if (!hayUsuarios) return ir("/instalar");
    if (ruta === "GET /ingresar") return html(pagina("Ingresar", INGRESO));
    if (ruta === "POST /ingresar") {
      const correo = String(entrada.correo ?? "").trim().toLowerCase();
      await db.run("DELETE FROM _intentos WHERE en < ?", [Date.now() - 900000]);
      const [{ n }] = await db.all("SELECT COUNT(*) AS n FROM _intentos WHERE correo = ?", [correo]);
      if (n >= 5) return html(pagina("Ingresar", '<p class="aviso">Demasiados intentos. Espere 15 minutos.</p>'), 429);
      const [u] = await db.all("SELECT * FROM _usuarios WHERE correo = ?", [correo]);
      if (!u || (await clave(String(entrada.password ?? ""), u.sal)) !== u.huella) {
        await db.run("INSERT INTO _intentos (correo, en) VALUES (?, ?)", [correo, Date.now()]);
        return html(pagina("Ingresar", `<p class="aviso" role="alert">Correo o contraseña incorrectos.</p>${INGRESO}`), 401);
      }
      return sesion(u.id, url);
    }

    const u = await usuarioDe(request);
    if (!u) return esApi ? json({ error: "Sin sesión." }, 401) : ir("/ingresar");
    ctx.usuario = u;
    const negar = (status = 403) => (esApi ? json({ error: status === 403 ? "Sin permiso." : "No encontrado." }, status) : html(pagina(status === 403 ? "Sin permiso" : "No encontrado", "", u), status));
    if (ruta === "POST /salir") {
      await db.run("DELETE FROM _sesiones WHERE usuario = ?", [u.id]);
      return ir("/ingresar", { "set-cookie": "s=; Path=/; Max-Age=0" });
    }
    if (url.pathname === "/") return ir("/panel");
    if (ruta === "GET /panel") {
      const lineas = [];
      for (const m of modulos.filter((x) => puedeVer(x, u))) for (const t of m.tablas ?? []) lineas.push(`<tr><td><a href="/m/${m.id}/${t.id}">${esc(t.titulo)}</a></td><td>${(await filas(t, ctx)).length}</td></tr>`);
      return html(pagina("Panel", tabla(["Sección", "Registros"], lineas), u));
    }
    if (url.pathname === "/usuarios") {
      if (u.rol !== "admin") return negar();
      let aviso = "";
      if (esPost) {
        try { await auditar(u, "crear usuario", "_usuarios", await crearUsuario(entrada, entrada.rol)); return ir("/usuarios"); }
        catch (e) { if (!(e instanceof Rechazo)) throw e; aviso = `<p class="aviso" role="alert">${esc(e.message)}</p>`; }
      }
      const lista = await db.all("SELECT correo, rol FROM _usuarios ORDER BY id");
      const alta = formulario("/usuarios", [...CUENTA, ["rol", "Rol", "opcion", { req: true, opciones: ROLES }]], "Crear");
      return html(pagina("Usuarios", `${aviso}${tabla(["Correo", "Rol"], lista.map((x) => `<tr><td>${esc(x.correo)}</td><td>${esc(x.rol)}</td></tr>`))}<h2>Nuevo usuario</h2>${alta}`, u), aviso ? 400 : 200);
    }
    if (ruta === "GET /api/modulos") return json(modulos.map((m) => ({ id: m.id, version: m.version, titulo: m.titulo, tablas: (m.tablas ?? []).map((t) => t.id) })));

    const [, zona, mid, tid, id, extra, accionId] = url.pathname.split("/");
    if (zona === "m" && mid && !tid) {
      const m = modulos.find((x) => x.id === mid);
      if (!m || !puedeVer(m, u)) return negar(404);
      const panel = m.panel ? tabla(["Indicador", "Valor"], (await m.panel(ctx)).map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`)) : "";
      return html(pagina(m.titulo, `${(m.tablas ?? []).map((t) => `<p><a href="/m/${m.id}/${t.id}">${esc(t.titulo)}</a></p>`).join("")}${panel}`, u));
    }
    if (zona !== "m" && zona !== "api") return negar(404);

    const x = tablaDe(mid, tid);
    if (!x || !puedeVer(x.m, u)) return negar(404);
    const { m, t } = x;
    const base = `/m/${m.id}/${t.id}`;
    if (esPost && !puedeEditar(m, t, u)) return negar();
    let aviso = "";
    try {
      if (zona === "api") return esPost ? json({ id: await guardar(t, ctx, entrada) }, 201) : json(await filas(t, ctx));
      if (id) {
        const f = await fila(t, Number(id), ctx);
        if (!f) return negar(404);
        if (esPost && extra === "accion") {
          const a = t.acciones?.find((y) => y.id === accionId);
          if (!a || !(a.roles ?? EDITAN).includes(u.rol)) return negar();
          const cambio = await a.ejecutar(f, leer(a.pedir ?? [], entrada), ctx);
          const cols = Object.keys(cambio ?? {});
          if (cols.length) await db.run(`UPDATE ${t.id} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, [...cols.map((c) => cambio[c]), f.id]);
          await auditar(u, a.id, t.id, f.id);
          return ir(`${base}/${f.id}`);
        }
        if (esPost && extra === "borrar") {
          if (u.rol !== "admin") return negar();
          await db.run(`DELETE FROM ${t.id} WHERE id = ?`, [f.id]);
          await auditar(u, "borrar", t.id, f.id);
          return ir(base);
        }
        if (esPost) {
          if (t.sinEdicion) return negar();
          await guardar(t, ctx, entrada, f);
          return ir(`${base}/${f.id}`);
        }
      } else if (esPost) { await guardar(t, ctx, entrada); return ir(base); }
    } catch (e) {
      if (!(e instanceof Rechazo)) throw e;
      if (esApi) return json({ error: e.message }, 400);
      aviso = `<p class="aviso" role="alert">${esc(e.message)}</p>`;
    }
    const visibles = t.campos.filter((c) => !c[3]?.oculto);
    if (id) {
      const f = await fila(t, Number(id), ctx);
      const ficha = tabla(["Dato", "Valor"], visibles.map((c) => `<tr><td>${esc(c[1])}</td><td>${esc(mostrar(c, f[c[0]]))}</td></tr>`));
      const acciones = (t.acciones ?? []).filter((a) => (a.roles ?? EDITAN).includes(u.rol) && puedeEditar(m, t, u)).map((a) => `<h2>${esc(a.titulo)}</h2>${formulario(`${base}/${f.id}/accion/${a.id}`, a.pedir ?? [], a.titulo)}`).join("");
      const editar = puedeEditar(m, t, u) && !t.sinEdicion ? `<h2>Editar</h2>${formulario(`${base}/${f.id}`, t.campos, "Guardar", f)}` : "";
      const borrar = u.rol === "admin" && puedeEditar(m, t, u) ? `<form method="post" action="${base}/${f.id}/borrar"><button>Eliminar registro</button></form>` : "";
      return html(pagina(`${t.titulo} #${f.id}`, aviso + ficha + acciones + editar + borrar, u), aviso ? 400 : 200);
    }
    const cols = visibles.filter((c) => c[2] !== "largo").slice(0, 5);
    const lineas = (await filas(t, ctx)).map((f) => `<tr><td><a href="${base}/${f.id}">#${f.id}</a></td>${cols.map((c) => `<td>${esc(mostrar(c, f[c[0]]))}</td>`).join("")}</tr>`);
    const alta = puedeEditar(m, t, u) ? `<h2>Nuevo</h2>${formulario(base, t.campos, "Guardar")}` : "";
    return html(pagina(t.titulo, aviso + tabla(["N.º", ...cols.map((c) => c[1])], lineas) + alta, u), aviso ? 400 : 200);
  }

  return {
    async fetch(request) {
      try { return await responder(request); }
      catch (e) {
        if (e instanceof Rechazo) return json({ error: e.message }, 400);
        console.error(e);
        return json({ error: "La operación falló." }, 500);
      }
    },
  };
}
