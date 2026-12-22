// Lo que usa la puerta del sitio (api/gate.js): comprobar el código de acceso y entregar la cookie que revisa el
// portero (middleware.js). El código vive sólo en Vercel, en GATE_PIN; sin él no se abre con nada.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

const digest = (s) => createHash('sha256').update(String(s)).digest();
// Raíz de la firma: la misma que lee el portero. Cambiarla pide el código otra vez en todos los aparatos.
const root = () => process.env.LAB_KEY || process.env.BLOB_READ_WRITE_TOKEN || '';
const GATE_COOKIE = '__Host-morphiq-gate';
const GATE_DAYS = 180;

export const gateOn = () => Boolean(root());
export async function gatePinOk(pin) {
  if (typeof pin !== 'string' || pin.length < 4 || pin.length > 64 || !root() || !process.env.GATE_PIN) return false;
  return timingSafeEqual(digest(pin), digest(process.env.GATE_PIN));
}
// La firma se calcula igual en middleware.js: HMAC-SHA256(sha256('morphiq-lab:gate:' + raíz), caducidad).
export const gateCookie = () => {
  const exp = Date.now() + GATE_DAYS * 864e5;
  const firma = createHmac('sha256', digest(`morphiq-lab:gate:${root()}`)).update(String(exp)).digest('base64url');
  return `${GATE_COOKIE}=${exp}.${firma}; Max-Age=${GATE_DAYS * 86400}; Path=/; HttpOnly; Secure; SameSite=Lax`;
};

/** Defensa CSRF además de SameSite: lo que cambia estado debe venir de este mismo origen. */
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.host; } catch (_) { return false; }
}

// Freno contra adivinar el código: 8 fallos por IP y minuto (por instancia).
const fails = new Map();
const ipOf = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconocida';
export function tooMany(req) { const f = fails.get(ipOf(req)); return Boolean(f && f.n >= 8 && Date.now() - f.t < 60_000); }
export function noteFail(req) {
  const ip = ipOf(req), f = fails.get(ip);
  if (!f || Date.now() - f.t > 60_000) fails.set(ip, { n: 1, t: Date.now() }); else f.n += 1;
  if (fails.size > 5000) fails.clear();
}
