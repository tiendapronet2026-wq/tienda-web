import "server-only";
import { createPrivateKey, createPublicKey, createHash, hkdfSync, sign } from "node:crypto";

// La firma sale de un secreto que el servidor ya tiene; no hay una clave nueva que copiar.
function clavePrivada() {
  const secreto = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secreto) return null;
  const semilla = Buffer.from(hkdfSync("sha256", secreto, "tiendapro", "tiendapro-ia-firma-v1", 32));
  return createPrivateKey({
    key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), semilla]),
    format: "der",
    type: "pkcs8",
  });
}

export function clavePublicaIA(): string | null {
  const privada = clavePrivada();
  if (!privada) return null;
  return createPublicKey(privada).export({ format: "der", type: "spki" }).subarray(-32).toString("base64");
}

export function firmarPedidoIA(cuerpo: string, momento: number): string | null {
  const privada = clavePrivada();
  if (!privada) return null;
  const huella = createHash("sha256").update(cuerpo).digest("hex");
  return sign(null, Buffer.from(`${momento}.${huella}`), privada).toString("base64");
}
