/**
 * BancoEstafo · servidor en Google Apps Script (banco ficticio escolar, dinero ficticio).
 * Los datos viven en la planilla de Google Drive a la que está vinculado este script.
 *
 * Instalación (una vez):
 *  1. Crea una planilla nueva en Google Drive (por ejemplo "BancoEstafo - datos").
 *  2. Extensiones › Apps Script. Borra lo que aparece y pega TODO este archivo. Guarda.
 *  3. Arriba elige la función "configurar" y presiona Ejecutar. Acepta los permisos.
 *  4. Implementar › Nueva implementación › tipo "Aplicación web".
 *     Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario. Implementar.
 *  5. Copia la URL de la aplicación web (termina en /exec) y pégala en la app.
 *
 * Reglas que se aplican aquí y no en el teléfono:
 *  - Solo profesores y el administrador pueden abonar (crear) dinero.
 *  - Nadie gasta más de su saldo. Las claves se guardan con hash y se revisan aquí.
 *  - Tres claves incorrectas seguidas bloquean la cuenta hasta que un profesor la desbloquee.
 *  - El administrador (el primero en usar la app) agrega profesores.
 * Profesor Gonzalo George Toledo
 */

const HOJAS = {U: "Usuarios", M: "Movimientos", C: "Codigos", A: "Actividades", R: "Resultados"};
const CU = ["id", "rol", "nombre", "curso", "saldo", "estado", "codigo", "disp", "sal", "pa", "pt", "pc", "fallos", "bloqueado", "tarjeta", "creado", "creadoPor"];
const CM = ["fecha", "tipo", "deId", "deNombre", "aId", "aNombre", "monto", "detalle", "porId", "porNombre"];
const CC = ["codigo", "tipo", "usuarioId", "monto", "detalle", "estado", "creado", "pagadorId", "resuelto"];
const CA = ["id", "nombre", "compras", "creado", "creadoPor"];
const CR = ["fecha", "usuarioId", "nombre", "curso", "actividad", "total", "correctas", "errores", "cajero"];
const COLS = {U: CU, M: CM, C: CC, A: CA, R: CR};
const TEXTO = {A: ["id"], R: ["usuarioId"], U: ["id", "codigo", "disp", "sal", "pa", "pt", "pc", "tarjeta", "curso"], M: ["deId", "aId", "porId"], C: ["codigo", "usuarioId", "pagadorId"]};
const VENCE = {cobro: 30, giro: 60};   // minutos
const ALFA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/* ---------- instalación ---------- */
function configurar() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(HOJAS).forEach(k => crearHoja(ss, k));
  const h = ss.getSheetByName("Hoja 1") || ss.getSheetByName("Sheet1");
  if (h && ss.getSheets().length > 3 && h.getLastRow() === 0) ss.deleteSheet(h);
  return "Listo: ahora implementa el script como aplicación web.";
}

/* ---------- entrada ---------- */
function doGet() { return salida({ok: true, app: "BancoEstafo"}); }
function doPost(e) {
  let r;
  try {
    const q = JSON.parse(e.postData.contents);
    const f = API[q.a];
    if (!f) throw err("Acción desconocida.");
    r = (ESCRIBE.indexOf(q.a) >= 0 ? con(() => f(q)) : f(q)) || {};
    r.ok = true;
  } catch (x) {
    r = Object.assign({ok: false, error: x && x.usr ? x.message : "Error del servidor: " + x}, (x && x.extra) || {});
  }
  return salida(r);
}
function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function err(m, extra) { const e = new Error(m); e.usr = true; e.extra = extra; return e; }
function con(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw err("El banco está ocupado. Intenta de nuevo en unos segundos.");
  try { return fn(); } finally { SpreadsheetApp.flush(); l.releaseLock(); }
}

/* ---------- planilla ---------- */
function crearHoja(ss, k) {
  const cols = COLS[k]; let sh = ss.getSheetByName(HOJAS[k]);
  if (!sh) sh = ss.insertSheet(HOJAS[k]);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight("bold");
    sh.setFrozenRows(1);
    TEXTO[k].forEach(c => sh.getRange(1, cols.indexOf(c) + 1, sh.getMaxRows(), 1).setNumberFormat("@"));
  }
  return sh;
}
/* las hojas que falten se crean solas (por ejemplo, al actualizar el script en una planilla antigua) */
function hoja(k) { const ss = SpreadsheetApp.getActive(); return ss.getSheetByName(HOJAS[k]) || crearHoja(ss, k); }
function leer(k, cols) {
  const v = hoja(k).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) { const o = {_f: i + 1}; cols.forEach((c, j) => o[c] = v[i][j]); out.push(o); }
  return out;
}
function fila(cols, o) { return cols.map(c => o[c] === undefined || o[c] === null ? "" : o[c]); }
function escribir(k, cols, o) { hoja(k).getRange(o._f, 1, 1, cols.length).setValues([fila(cols, o)]); }
function agregar(k, cols, lista) {
  if (!lista.length) return;
  const sh = hoja(k), f0 = sh.getLastRow() + 1;
  sh.getRange(f0, 1, lista.length, cols.length).setValues(lista.map(o => fila(cols, o)));
  lista.forEach((o, i) => o._f = f0 + i);
}
const usuarios = () => leer("U", CU).map(u => Object.assign(u, {saldo: Number(u.saldo) || 0, fallos: Number(u.fallos) || 0, id: String(u.id), codigo: String(u.codigo), tarjeta: String(u.tarjeta), curso: String(u.curso)}));
const codigos = () => leer("C", CC).map(c => Object.assign(c, {codigo: String(c.codigo), usuarioId: String(c.usuarioId), monto: Number(c.monto) || 0}));

/* ---------- utilidades ---------- */
function hash(s, sal) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + "|" + s, Utilities.Charset.UTF_8)); }
function azar(n, alfa) { let s = ""; for (let i = 0; i < n; i++) s += alfa[Math.floor(Math.random() * alfa.length)]; return s; }
const debil = v => /^(\d)\1+$/.test(v) || "0123456789".indexOf(v) >= 0 || "9876543210".indexOf(v) >= 0;
const esProf = u => u.rol === "profesor" || u.rol === "admin";
const bloq = u => u.bloqueado === "sí";
function monto(x) { const m = Math.round(Number(x)); if (!(m > 0) || m > 9999999) throw err("Monto no válido."); return m; }
function clave(v, n, nombre) {
  v = String(v || "");
  if (!new RegExp("^\\d{" + n + "}$").test(v)) throw err(nombre + ": deben ser " + n + " dígitos.");
  if (debil(v)) throw err(nombre + ": es muy fácil de adivinar.");
  return v;
}
function perfil(u) { return {id: u.id, nombre: u.nombre, rol: u.rol, curso: u.curso, saldo: u.saldo, tarjeta: !!u.tarjeta}; }
function nuevoCodigoActivacion(us) { let c; do { c = azar(8, ALFA); } while (us.some(x => x.codigo === c)); return c; }
function nuevoCodigo6(cs) { let c; do { c = String(Math.floor(Math.random() * 1e6)).padStart(6, "0"); } while (cs.some(x => x.codigo === c && x.estado === "pendiente")); return c; }
const vencido = c => Date.now() > new Date(c.creado).getTime() + VENCE[c.tipo] * 60000;
function mov(tipo, de, a, m, detalle, por) {
  return {fecha: new Date(), tipo, deId: de ? de.id : "", deNombre: de ? de.nombre : "", aId: a ? a.id : "", aNombre: a ? a.nombre : "", monto: m, detalle: detalle || "", porId: por ? por.id : "", porNombre: por ? por.nombre : ""};
}

/* ---------- sesiones ---------- */
function sesionNueva(uid) { const t = Utilities.getUuid(); CacheService.getScriptCache().put("s_" + t, uid, 21600); return t; }
function quien(q) {
  const uid = q.s && CacheService.getScriptCache().get("s_" + q.s);
  if (!uid) throw err("Tu sesión terminó. Vuelve a entrar.", {sesion: true});
  const us = usuarios(), u = us.find(x => x.id === uid);
  if (!u || u.estado !== "activo") throw err("Esta cuenta no está disponible.", {sesion: true});
  if (bloq(u)) throw err("Cuenta bloqueada. Pide a un profesor que la desbloquee.", {sesion: true, bloqueada: true});
  return {u, us};
}
function verificar(u, k, v) {
  if (bloq(u)) throw err("Cuenta bloqueada. Pide a un profesor que la desbloquee.", {bloqueada: true});
  if (u[k] && hash(String(v || ""), u.sal + k) === u[k]) {
    if (u.fallos) { u.fallos = 0; escribir("U", CU, u); }
    return;
  }
  u.fallos += 1;
  if (u.fallos >= 3) u.bloqueado = "sí";
  escribir("U", CU, u);
  const q = Math.max(0, 3 - u.fallos);
  throw err(bloq(u) ? "Clave incorrecta. La cuenta quedó bloqueada: pide a un profesor que la desbloquee."
    : "Clave incorrecta. " + (q === 1 ? "Queda 1 intento." : "Quedan " + q + " intentos."), {quedan: q, bloqueada: bloq(u)});
}
function ponerClaves(u, q) {
  const pa = clave(q.pa, 4, "Clave de acceso"), pt = clave(q.pt, 4, "PIN de la tarjeta"), pc = clave(q.pc, 6, "Clave de aprobación");
  if (pa === pt) throw err("La clave de acceso y el PIN de la tarjeta deben ser distintos.");
  u.sal = azar(16, ALFA); u.pa = hash(pa, u.sal + "pa"); u.pt = hash(pt, u.sal + "pt"); u.pc = hash(pc, u.sal + "pc");
  const disp = azar(32, ALFA); u.disp = hash(disp, "disp");
  u.codigo = ""; u.fallos = 0; u.bloqueado = "";
  return disp;
}
function frenoActivacion(fallo) {
  const c = CacheService.getScriptCache(), n = Number(c.get("actfail") || 0);
  if (n >= 30) throw err("Demasiados códigos incorrectos. Espera unos minutos.");
  if (fallo) c.put("actfail", String(n + 1), 600);
}

/* ---------- acciones ---------- */
const ESCRIBE = ["crearAdmin", "activarClaves", "login", "transferir", "cobroCrear", "cobroPagar", "cobroAnular", "giroCrear", "giroAnular",
  "tarjetaVincular", "cambiarClave", "cajaSaldo", "cajaVenta", "cajaGiro", "cajaGiroCodigoOk", "profCrear", "profAbonar", "profRestablecer",
  "profDesbloquear", "profTarjeta", "profDesactivar", "adminProfesor", "profDescontar", "cajaPin", "actGuardar", "actBorrar", "actResultado", "profAtender"];

const API = {
  estado() { return {hayAdmin: usuarios().some(u => u.rol === "admin")}; },

  crearAdmin(q) {
    const us = usuarios();
    if (us.some(u => u.rol === "admin")) throw err("El banco ya tiene administrador.");
    const nombre = String(q.nombre || "").trim().slice(0, 40); if (!nombre) throw err("Escribe tu nombre.");
    const u = {id: "u" + azar(10, ALFA), rol: "admin", nombre, curso: "Profesores", saldo: 0, estado: "activo", creado: new Date(), creadoPor: "inicio"};
    const disp = ponerClaves(u, q); agregar("U", CU, [u]);
    return {uid: u.id, disp, sesion: sesionNueva(u.id), perfil: perfil(u)};
  },

  activar(q) {
    const c = String(q.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const u = c && usuarios().find(x => x.codigo === c && x.estado === "activo");
    frenoActivacion(!u);
    if (!u) throw err("Código no válido. Revisa que esté bien escrito.");
    return {nombre: u.nombre, rol: u.rol, curso: u.curso};
  },
  activarClaves(q) {
    const c = String(q.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const u = c && usuarios().find(x => x.codigo === c && x.estado === "activo");
    frenoActivacion(!u);
    if (!u) throw err("Código no válido.");
    const disp = ponerClaves(u, q); escribir("U", CU, u);
    return {uid: u.id, disp, sesion: sesionNueva(u.id), perfil: perfil(u)};
  },
  login(q) {
    const u = usuarios().find(x => x.id === String(q.uid || ""));
    if (!u || u.estado !== "activo" || !u.disp || hash(String(q.disp || ""), "disp") !== u.disp)
      throw err("Este teléfono ya no está vinculado a la cuenta. Pide un código nuevo a un profesor.", {desvinculado: true});
    verificar(u, "pa", q.pa);
    return {sesion: sesionNueva(u.id), perfil: perfil(u)};
  },

  yo(q) {
    const {u} = quien(q);
    const ms = leer("M", CM).filter(m => String(m.deId) === u.id || String(m.aId) === u.id).slice(-60).reverse().map(m => ({
      t: new Date(m.fecha).getTime(), tipo: m.tipo, m: Number(m.monto), signo: String(m.aId) === u.id ? 1 : -1,
      otro: String(m.aId) === u.id ? m.deNombre : m.aNombre, detalle: m.detalle}));
    const cs = codigos().filter(c => c.usuarioId === u.id && c.estado === "pendiente" && !vencido(c))
      .map(c => ({codigo: c.codigo, tipo: c.tipo, m: c.monto, detalle: c.detalle, vence: new Date(c.creado).getTime() + VENCE[c.tipo] * 60000}));
    return {perfil: perfil(u), movs: ms, codigos: cs};
  },
  directorio(q) {
    const {us} = quien(q);
    return {lista: us.filter(x => x.estado === "activo").map(x => ({id: x.id, nombre: x.nombre, curso: x.curso, rol: x.rol}))
      .sort((a, b) => (a.curso + a.nombre).localeCompare(b.curso + b.nombre, "es"))};
  },

  transferir(q) {
    const {u, us} = quien(q); verificar(u, "pc", q.pc);
    const d = us.find(x => x.id === String(q.a) && x.estado === "activo");
    if (!d || d.id === u.id) throw err("Elige otra cuenta como destinatario.");
    const m = monto(q.m); if (u.saldo < m) throw err("Saldo insuficiente.");
    u.saldo -= m; d.saldo += m; escribir("U", CU, u); escribir("U", CU, d);
    agregar("M", CM, [mov("Transferencia", u, d, m, String(q.g || "").slice(0, 40), u)]);
    return {saldo: u.saldo, a: d.nombre};
  },

  cobroCrear(q) {
    const {u} = quien(q), m = monto(q.m), cs = codigos();
    const c = {codigo: nuevoCodigo6(cs), tipo: "cobro", usuarioId: u.id, monto: m, detalle: String(q.g || "").slice(0, 40), estado: "pendiente", creado: new Date()};
    agregar("C", CC, [c]);
    return {codigo: c.codigo, vence: c.creado.getTime() + VENCE.cobro * 60000};
  },
  cobroVer(q) {
    const {u, us} = quien(q), c = codigos().find(x => x.codigo === String(q.codigo) && x.tipo === "cobro" && x.estado === "pendiente");
    if (!c || vencido(c)) throw err("Código de cobro no válido o vencido.");
    if (c.usuarioId === u.id) throw err("Ese cobro es tuyo: compártelo con quien te va a pagar.");
    const v = us.find(x => x.id === c.usuarioId);
    return {vendedor: v ? v.nombre : "?", m: c.monto, detalle: c.detalle};
  },
  cobroPagar(q) {
    const {u, us} = quien(q); verificar(u, "pc", q.pc);
    const c = codigos().find(x => x.codigo === String(q.codigo) && x.tipo === "cobro" && x.estado === "pendiente");
    if (!c || vencido(c)) throw err("Código de cobro no válido o vencido.");
    if (c.usuarioId === u.id) throw err("No puedes pagarte a ti mismo.");
    const v = us.find(x => x.id === c.usuarioId && x.estado === "activo"); if (!v) throw err("La cuenta que cobra no está disponible.");
    if (u.saldo < c.monto) throw err("Saldo insuficiente.");
    u.saldo -= c.monto; v.saldo += c.monto; escribir("U", CU, u); escribir("U", CU, v);
    c.estado = "pagado"; c.pagadorId = u.id; c.resuelto = new Date(); escribir("C", CC, c);
    agregar("M", CM, [mov("Pago con código", u, v, c.monto, c.detalle, u)]);
    return {saldo: u.saldo, vendedor: v.nombre, m: c.monto, detalle: c.detalle};
  },
  cobroEstado(q) {
    const {u, us} = quien(q), c = codigos().find(x => x.codigo === String(q.codigo) && x.usuarioId === u.id && x.tipo === "cobro");
    if (!c) throw err("No se encontró el cobro.");
    const p = c.pagadorId && us.find(x => x.id === String(c.pagadorId));
    return {estado: c.estado === "pendiente" && vencido(c) ? "vencido" : c.estado, pagador: p ? p.nombre : ""};
  },
  cobroAnular(q) {
    const {u} = quien(q), c = codigos().find(x => x.codigo === String(q.codigo) && x.usuarioId === u.id && x.estado === "pendiente");
    if (c) { c.estado = "anulado"; c.resuelto = new Date(); escribir("C", CC, c); }
    return {};
  },

  giroCrear(q) {
    const {u} = quien(q); verificar(u, "pc", q.pc);
    const m = monto(q.m), cs = codigos();
    const reservado = cs.filter(c => c.usuarioId === u.id && c.tipo === "giro" && c.estado === "pendiente" && !vencido(c)).reduce((s, c) => s + c.monto, 0);
    if (u.saldo - reservado < m) throw err("Saldo insuficiente para ese giro.");
    const c = {codigo: nuevoCodigo6(cs), tipo: "giro", usuarioId: u.id, monto: m, detalle: "Giro sin tarjeta", estado: "pendiente", creado: new Date()};
    agregar("C", CC, [c]);
    return {codigo: c.codigo, vence: c.creado.getTime() + VENCE.giro * 60000};
  },
  giroAnular(q) { return API.cobroAnular(q); },

  tarjetaVincular(q) {
    const {u, us} = quien(q); verificar(u, "pc", q.pc);
    const tag = String(q.tag || ""); if (!tag) throw err("No se leyó la tarjeta.");
    us.filter(x => x.tarjeta === tag && x.id !== u.id).forEach(x => { x.tarjeta = ""; escribir("U", CU, x); });
    u.tarjeta = tag; escribir("U", CU, u);
    return {};
  },
  cambiarClave(q) {
    const {u} = quien(q), k = String(q.k);
    const N = {pa: [4, "Clave de acceso"], pt: [4, "PIN de la tarjeta"], pc: [6, "Clave de aprobación"]}[k];
    if (!N) throw err("Clave desconocida.");
    verificar(u, k, q.actual);
    const v = clave(q.nueva, N[0], N[1]);
    if (v === String(q.actual)) throw err("La nueva clave debe ser distinta de la actual.");
    u[k] = hash(v, u.sal + k); escribir("U", CU, u);
    return {};
  },

  /* ---- caja: el teléfono de quien cobra funciona como terminal ---- */
  cajaIdentificar(q) {
    const {us} = quien(q), tag = String(q.tag || "");
    const t = tag && us.find(x => x.tarjeta === tag && x.estado === "activo");
    return t ? {uid: t.id, nombre: t.nombre} : {uid: null};
  },
  cajaSaldo(q) {
    const {us} = quien(q), t = us.find(x => x.id === String(q.uid) && x.estado === "activo");
    if (!t) throw err("Cuenta no encontrada.");
    if (!t.pt) throw err("Tarjeta no activada.");
    verificar(t, "pt", q.pin);
    return {saldo: t.saldo, nombre: t.nombre};
  },
  cajaVenta(q) {
    const {u, us} = quien(q), t = us.find(x => x.id === String(q.uid) && x.estado === "activo");
    if (!t) throw err("Cuenta no encontrada.");
    if (t.id === u.id) throw err("No puedes cobrarte a ti mismo.");
    if (!t.pt) throw err("Tarjeta no activada.");
    verificar(t, "pt", q.pin);
    const m = monto(q.m), aut = String(100000 + Math.floor(Math.random() * 900000));
    if (t.saldo < m) return {aprobada: false, nombre: t.nombre};
    t.saldo -= m; u.saldo += m; escribir("U", CU, t); escribir("U", CU, u);
    agregar("M", CM, [mov("Compra en caja", t, u, m, String(q.g || "").slice(0, 40), u)]);
    return {aprobada: true, aut, nombre: t.nombre};
  },
  cajaGiro(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo un profesor puede entregar giros.");
    const t = us.find(x => x.id === String(q.uid) && x.estado === "activo");
    if (!t) throw err("Cuenta no encontrada."); if (!t.pt) throw err("Tarjeta no activada.");
    verificar(t, "pt", q.pin);
    const m = monto(q.m), aut = String(100000 + Math.floor(Math.random() * 900000));
    if (t.saldo < m) return {aprobada: false, nombre: t.nombre};
    t.saldo -= m; escribir("U", CU, t);
    agregar("M", CM, [mov("Giro con tarjeta", t, null, m, "Entregado por " + u.nombre, u)]);
    return {aprobada: true, aut, nombre: t.nombre};
  },
  cajaGiroCodigo(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo un profesor puede entregar giros.");
    const c = codigos().find(x => x.codigo === String(q.codigo) && x.tipo === "giro" && x.estado === "pendiente");
    if (!c || vencido(c)) throw err("Código de giro no válido o vencido.");
    const t = us.find(x => x.id === c.usuarioId);
    return {nombre: t ? t.nombre : "?", m: c.monto};
  },
  cajaGiroCodigoOk(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo un profesor puede entregar giros.");
    const c = codigos().find(x => x.codigo === String(q.codigo) && x.tipo === "giro" && x.estado === "pendiente");
    if (!c || vencido(c)) throw err("Código de giro no válido o vencido.");
    const t = us.find(x => x.id === c.usuarioId && x.estado === "activo"); if (!t) throw err("Cuenta no disponible.");
    const aut = String(100000 + Math.floor(Math.random() * 900000));
    if (t.saldo < c.monto) return {aprobada: false, nombre: t.nombre, m: c.monto};
    t.saldo -= c.monto; escribir("U", CU, t);
    c.estado = "usado"; c.pagadorId = u.id; c.resuelto = new Date(); escribir("C", CC, c);
    agregar("M", CM, [mov("Giro con código", t, null, c.monto, "Entregado por " + u.nombre, u)]);
    return {aprobada: true, aut, nombre: t.nombre, m: c.monto};
  },

  /* ---- profesores ---- */
  profLista(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const lista = us.filter(x => x.estado === "activo").map(x => ({id: x.id, rol: x.rol, nombre: x.nombre, curso: x.curso, saldo: x.saldo,
      codigo: x.codigo || "", bloqueado: bloq(x), tarjeta: !!x.tarjeta, activada: !!x.pa}))
      .sort((a, b) => (a.curso + a.nombre).localeCompare(b.curso + b.nombre, "es"));
    const ms = leer("M", CM).slice(-120).reverse().map(m => ({t: new Date(m.fecha).getTime(), tipo: m.tipo, de: m.deNombre, a: m.aNombre, m: Number(m.monto), detalle: m.detalle, por: m.porNombre}));
    const total = lista.reduce((s, x) => s + x.saldo, 0);
    return {lista, movs: ms, total, soyAdmin: u.rol === "admin"};
  },
  profCrear(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores."); verificar(u, "pc", q.pc);
    const curso = String(q.curso || "").trim().slice(0, 20) || "Sin curso", s0 = Number(q.saldo) > 0 ? monto(q.saldo) : 0;
    const ya = new Set(us.filter(x => x.estado === "activo").map(x => (x.curso + "|" + x.nombre).toLowerCase()));
    const nuevos = [], movs = []; let omitidos = 0;
    (q.nombres || []).map(n => String(n).trim().slice(0, 40)).filter(Boolean).forEach(nombre => {
      const k = (curso + "|" + nombre).toLowerCase(); if (ya.has(k)) { omitidos++; return; } ya.add(k);
      const n = {id: "u" + azar(10, ALFA), rol: "estudiante", nombre, curso, saldo: s0, estado: "activo", codigo: nuevoCodigoActivacion(us.concat(nuevos)), fallos: 0, creado: new Date(), creadoPor: u.nombre};
      nuevos.push(n); if (s0) movs.push(mov("Abono", null, n, s0, "Saldo inicial", u));
    });
    if (nuevos.length > 200) throw err("Agrega como máximo 200 estudiantes a la vez.");
    agregar("U", CU, nuevos); agregar("M", CM, movs);
    return {creados: nuevos.map(n => ({nombre: n.nombre, curso: n.curso, codigo: n.codigo})), omitidos};
  },
  profAbonar(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo un profesor puede abonar dinero."); verificar(u, "pc", q.pc);
    const m = monto(q.m), ids = new Set((q.uids || []).map(String)), detalle = String(q.g || "Abono").slice(0, 40);
    const ts = us.filter(x => ids.has(x.id) && x.estado === "activo"); if (!ts.length) throw err("Elige a quién abonar.");
    ts.forEach(t => { t.saldo += m; escribir("U", CU, t); });
    agregar("M", CM, ts.map(t => mov("Abono", null, t, m, detalle, u)));
    return {n: ts.length};
  },
  profRestablecer(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const t = us.find(x => x.id === String(q.uid)); if (!t) throw err("Cuenta no encontrada.");
    if (t.rol !== "estudiante" && u.rol !== "admin") throw err("Solo el administrador puede restablecer a un profesor.");
    if (t.rol === "admin") throw err("El administrador no se puede restablecer desde la app.");
    ["disp", "sal", "pa", "pt", "pc", "bloqueado"].forEach(k => t[k] = ""); t.fallos = 0; t.codigo = nuevoCodigoActivacion(us);
    escribir("U", CU, t);
    return {codigo: t.codigo};
  },
  profDesbloquear(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const t = us.find(x => x.id === String(q.uid)); if (!t) throw err("Cuenta no encontrada.");
    if (t.rol !== "estudiante" && u.rol !== "admin") throw err("Solo el administrador puede desbloquear a un profesor.");
    t.bloqueado = ""; t.fallos = 0; escribir("U", CU, t);
    return {};
  },
  profTarjeta(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const t = us.find(x => x.id === String(q.uid)), tag = String(q.tag || ""); if (!t || !tag) throw err("Datos incompletos.");
    us.filter(x => x.tarjeta === tag && x.id !== t.id).forEach(x => { x.tarjeta = ""; escribir("U", CU, x); });
    t.tarjeta = tag; escribir("U", CU, t);
    return {};
  },
  profDesactivar(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const t = us.find(x => x.id === String(q.uid)); if (!t) throw err("Cuenta no encontrada.");
    if (t.id === u.id) throw err("No puedes desactivar tu propia cuenta.");
    if (t.rol !== "estudiante" && u.rol !== "admin") throw err("Solo el administrador puede quitar profesores.");
    if (t.rol === "admin") throw err("El administrador no se puede desactivar.");
    t.estado = "inactivo"; t.disp = ""; escribir("U", CU, t);
    return {};
  },
  /* el profesor atiende a un estudiante en su propio teléfono: el estudiante escribe su clave de acceso
     (o crea sus claves si aún no activó su cuenta; su código de activación sigue sirviendo para su propio teléfono) */
  profAtender(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const t = us.find(x => x.id === String(q.uid) && x.estado === "activo");
    if (!t || t.rol !== "estudiante") throw err("Elige una cuenta de estudiante.");
    if (!t.pa) {
      if (!q.pt) return {necesitaClaves: true, nombre: t.nombre};
      const codigo = t.codigo, disp = t.disp; ponerClaves(t, q); t.codigo = codigo; t.disp = disp; escribir("U", CU, t);
    } else verificar(t, "pa", q.pa);
    return {sesion: sesionNueva(t.id), perfil: perfil(t)};
  },
  profDescontar(q) {
    const {u, us} = quien(q); if (!esProf(u)) throw err("Solo un profesor puede descontar dinero."); verificar(u, "pc", q.pc);
    const t = us.find(x => x.id === String(q.uid) && x.estado === "activo"); if (!t) throw err("Cuenta no encontrada.");
    const m = monto(q.m); if (t.saldo < m) throw err("No puedes descontar más que su saldo (" + t.saldo + ").");
    t.saldo -= m; escribir("U", CU, t);
    agregar("M", CM, [mov("Descuento", t, null, m, String(q.g || "Descuento del profesor").slice(0, 40), u)]);
    return {saldo: t.saldo};
  },

  /* ---- actividades de práctica: compras con el saldo que fija el profesor; no tocan los saldos reales ---- */
  cajaPin(q) {
    const {us} = quien(q), t = us.find(x => x.id === String(q.uid) && x.estado === "activo");
    if (!t) throw err("Cuenta no encontrada."); if (!t.pt) throw err("Tarjeta no activada.");
    verificar(t, "pt", q.pin);
    return {nombre: t.nombre};
  },
  actLista(q) {
    quien(q);
    return {lista: leer("A", CA).map(a => { let ej = []; try { ej = JSON.parse(a.compras); } catch (e) {} return {id: String(a.id), nombre: a.nombre, ej}; })};
  },
  actGuardar(q) {
    const {u} = quien(q); if (!esProf(u)) throw err("Solo los profesores crean actividades.");
    const nombre = String(q.nombre || "").trim().slice(0, 30); if (!nombre) throw err("Ponle un nombre a la actividad.");
    const ej = (q.ej || []).slice(0, 60).map(e => ({d: String(e.d || "").trim().slice(0, 30), p: Math.round(Number(e.p)), s: Math.round(Number(e.s))}))
      .filter(e => e.d && e.p > 0 && e.s >= 0 && e.p <= 9999999 && e.s <= 9999999);
    if (!ej.length) throw err("Agrega al menos una compra.");
    const as = leer("A", CA), a = q.id && as.find(x => String(x.id) === String(q.id));
    if (a) { a.nombre = nombre; a.compras = JSON.stringify(ej); escribir("A", CA, a); return {id: String(a.id)}; }
    const n = {id: "a" + azar(8, ALFA), nombre, compras: JSON.stringify(ej), creado: new Date(), creadoPor: u.nombre};
    agregar("A", CA, [n]); return {id: n.id};
  },
  actBorrar(q) {
    const {u} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    const a = leer("A", CA).find(x => String(x.id) === String(q.id)); if (a) hoja("A").deleteRow(a._f);
    return {};
  },
  actResultado(q) {
    const {u, us} = quien(q), t = us.find(x => x.id === String(q.uid)); if (!t) throw err("Cuenta no encontrada.");
    agregar("R", CR, [{fecha: new Date(), usuarioId: t.id, nombre: t.nombre, curso: t.curso, actividad: String(q.actividad || "").slice(0, 30),
      total: Number(q.total) || 0, correctas: Number(q.correctas) || 0, errores: Number(q.errores) || 0, cajero: u.nombre}]);
    return {};
  },
  profResultados(q) {
    const {u} = quien(q); if (!esProf(u)) throw err("Solo para profesores.");
    return {lista: leer("R", CR).slice(-300).reverse().map(r => ({t: new Date(r.fecha).getTime(), nombre: r.nombre, curso: String(r.curso), act: r.actividad, tot: Number(r.total), ok1: Number(r.correctas), err: Number(r.errores)}))};
  },

  adminProfesor(q) {
    const {u, us} = quien(q); if (u.rol !== "admin") throw err("Solo el administrador agrega profesores."); verificar(u, "pc", q.pc);
    const nombre = String(q.nombre || "").trim().slice(0, 40); if (!nombre) throw err("Escribe el nombre del profesor.");
    const n = {id: "u" + azar(10, ALFA), rol: "profesor", nombre, curso: "Profesores", saldo: 0, estado: "activo", codigo: nuevoCodigoActivacion(us), fallos: 0, creado: new Date(), creadoPor: u.nombre};
    agregar("U", CU, [n]);
    return {nombre, codigo: n.codigo};
  }
};
