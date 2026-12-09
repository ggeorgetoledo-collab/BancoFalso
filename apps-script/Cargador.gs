/**
 * BancoEstafo · cargador del servidor (se pega UNA sola vez en Apps Script).
 *
 * El código del banco se lee desde el repositorio de GitHub del profesor
 * (apps-script/Codigo.gs) y se guarda 10 minutos en memoria. Cada vez que cambia
 * en GitHub, el banco se actualiza solo: no hay que volver a pegar nada ni
 * publicar una nueva versión. Además se guarda una copia de respaldo en la pestaña
 * oculta "Servidor" de esta planilla, que se usa si GitHub no responde.
 * Profesor Gonzalo George Toledo
 */

const FUENTE_ = "https://raw.githubusercontent.com/ggeorgetoledo-collab/BancoFalso/main/apps-script/Codigo.gs";
let BANCO_ = null;

function codigo_() {
  const cache = CacheService.getScriptCache();
  const guardado = cache.get("codigoBanco");
  if (guardado) return guardado;
  try {
    const r = UrlFetchApp.fetch(FUENTE_ + "?t=" + Date.now(), {muteHttpExceptions: true});
    const s = r.getContentText();
    if (r.getResponseCode() === 200 && s.indexOf("BancoEstafo") >= 0) {
      cache.put("codigoBanco", s, 600);
      respaldar_(s);
      return s;
    }
  } catch (e) {}
  return leerRespaldo_();
}

/* copia de respaldo en la pestaña oculta "Servidor": B1 = huella del código; A2, A3… = el código en partes */
function respaldar_(s) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Servidor");
  if (!sh) { sh = ss.insertSheet("Servidor"); sh.hideSheet(); }
  const huella = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
  if (sh.getRange("B1").getValue() === huella) return;
  const partes = [];
  for (let i = 0; i < s.length; i += 30000) partes.push([s.slice(i, i + 30000)]);
  sh.getRange("A:A").clearContent();
  sh.getRange("A1").setValue("Respaldo del código del servidor de BancoEstafo. No editar.");
  sh.getRange(2, 1, partes.length, 1).setNumberFormat("@").setValues(partes);
  sh.getRange("B1").setValue(huella);
}
function leerRespaldo_() {
  const sh = SpreadsheetApp.getActive().getSheetByName("Servidor");
  if (!sh || sh.getLastRow() < 2) throw new Error("No se pudo leer el código del banco desde GitHub ni desde el respaldo.");
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])).join("");
}

function banco_() {
  if (!BANCO_) BANCO_ = new Function(codigo_() + "\nreturn {doGet: doGet, doPost: doPost, configurar: configurar};")();
  return BANCO_;
}

function doGet(e) { return banco_().doGet(e); }
function doPost(e) {
  try { return banco_().doPost(e); }
  catch (x) {
    return ContentService.createTextOutput(JSON.stringify({ok: false, error: "No se pudo cargar el servidor del banco: " + x}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/* Ejecútala una vez después de pegar este cargador: pide los permisos y deja lista la copia de respaldo. */
function configurar() { CacheService.getScriptCache().remove("codigoBanco"); return banco_().configurar(); }

/* No se ejecuta: le indica a Google qué servicios usa el banco, para pedir los permisos correctos. */
function permisos_() {
  SpreadsheetApp.getActive(); CacheService.getScriptCache(); LockService.getScriptLock();
  PropertiesService.getScriptProperties(); Utilities.getUuid(); ContentService.createTextOutput(""); UrlFetchApp.fetch(FUENTE_);
}
