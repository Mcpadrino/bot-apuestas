import { createHash } from "node:crypto";

const windows = new Map();
const duration = 10 * 60 * 1000;
const maximum = 4096;

// Protección adicional por instancia. Supabase conserva sus propios límites.
export function allowAttempt(op, address, email, now = Date.now()) {
  if (!address) return true;
  const client = String(address).split(",")[0].trim().slice(0, 80);
  const fingerprint = value => createHash("sha256").update(value).digest("hex");
  const budgets = [
    [fingerprint(client), 60],
    [fingerprint([op, client, email || ""].join("\n")), op === "login" || !email ? 10 : 5],
  ];
  for (const [key, limit] of budgets) {
    const entry = windows.get(key);
    if (entry && entry.until > now && entry.count >= limit) return false;
  }
  for (const [key] of budgets) {
    const entry = windows.get(key);
    if (entry && entry.until > now) entry.count++;
    else {
      if (windows.size >= maximum) windows.delete(windows.keys().next().value);
      windows.set(key, { count:1, until:now + duration });
    }
  }
  return true;
}
