import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import webpush from "web-push";

const vapid = webpush.generateVAPIDKeys();
await writeFile(".env.nexo.local", [
  "BOT_CLAVE=" + randomBytes(48).toString("base64url"),
  "NEXO_JOB_KEY=" + randomBytes(48).toString("base64url"),
  "VAPID_PUBLIC=" + vapid.publicKey,
  "VAPID_PRIVATE=" + vapid.privateKey,
  "",
].join("\n"), { flag: "wx", mode: 0o600 });
console.log("Claves nuevas guardadas en .env.nexo.local. Abre el archivo en privado para copiarlo a los almacenes autorizados.");
