// Copia diaria de Tienda Pro a su propio Google Drive. Corre en los servidores de Google, sin computadora.
// Se instala en script.google.com con la cuenta de Tienda Pro; ver docs/RECUPERACION.md.
const ORIGEN = "https://www.tiendapro.net/api/respaldo";
const CARPETA = "Respaldos Tienda Pro (automático)";

/** Una sola vez: crea la clave, programa la copia diaria y muestra la huella a registrar en la base. */
function configurar() {
  const props = PropertiesService.getScriptProperties();
  let clave = props.getProperty("CLAVE");
  if (!clave) {
    clave = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
    props.setProperty("CLAVE", clave);
  }
  if (!ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === "respaldar")) {
    ScriptApp.newTrigger("respaldar").timeBased().everyDays(1).atHour(4).create();
  }
  const huella = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, clave)
    .map((b) => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
  console.log("HUELLA " + huella);
}

/** Si algo falla, lanza un error y Google avisa por correo al dueño del script. No borra copias anteriores. */
function respaldar() {
  const respuesta = UrlFetchApp.fetch(ORIGEN, {
    headers: { Authorization: "Bearer " + PropertiesService.getScriptProperties().getProperty("CLAVE") },
  });
  const datos = JSON.parse(respuesta.getContentText());
  const carpeta = carpetaDeRespaldos();
  const archivos = datos.archivos || [];
  for (const a of archivos) {
    // Cada archivo se copia una vez; si cambia de tamaño, se guarda otra copia.
    const nombre = a.bucket + "__" + a.nombre.replace(/\//g, "__") + "__" + a.bytes;
    if (a.url && !existe(nombre, carpeta)) {
      guardar(UrlFetchApp.fetch(a.url).getBlob().setName(nombre), carpeta);
    }
    delete a.url;
  }
  const fecha = Utilities.formatDate(new Date(), "America/Argentina/Buenos_Aires", "yyyy-MM-dd_HHmm");
  const blob = Utilities.newBlob(JSON.stringify(datos), "application/json", "base_" + fecha + ".json");
  guardar(Utilities.gzip(blob, "base_" + fecha + ".json.gz"), carpeta);
}

function carpetaDeRespaldos() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("CARPETA");
  if (!id) {
    id = Drive.Files.create({ name: CARPETA, mimeType: "application/vnd.google-apps.folder" }).id;
    props.setProperty("CARPETA", id);
  }
  return id;
}

function existe(nombre, carpeta) {
  const q = "name = '" + nombre.replace(/['\\]/g, "\\$&") + "' and '" + carpeta + "' in parents and trashed = false";
  return Drive.Files.list({ q: q, pageSize: 1 }).files.length > 0;
}

function guardar(blob, carpeta) {
  Drive.Files.create({ name: blob.getName(), parents: [carpeta] }, blob);
}
