// La puerta de MorphiqPOS: el punto de venta sólo se muestra a quien ya escribió el código de acceso en este
// dispositivo; a los demás se les sirve la pantalla de acceso (/gate). Página privada nueva → va en `matcher`.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { next, rewrite } from '@vercel/functions';

export const config = {
  runtime: 'nodejs',
  matcher: [
    '/', '/index', '/index.html', '/experiments.json',
    // Una sola página que sirve también /morphiqpos/<sección> (reescritura en vercel.json). Sólo un segmento: sus
    // archivos (/morphiqpos/js/…, /css/…, /assets/…) no pasan por aquí.
    '/morphiqpos', '/morphiqpos/', '/morphiqpos/index', '/morphiqpos/index.html', '/morphiqpos/:page',
    // El código de cada mesa abre el portal (reescritura en vercel.json): va tras la misma puerta.
    '/m/:llave',
    // La tarjeta de un cliente, con su enlace (va después de `#`: aquí no llega). Igual que el de la mesa.
    '/t',
    // La página donde la gente aparta su mesa (reescritura en vercel.json): igual.
    '/r/:enlace',
    // La app firmada de Android: sólo con acceso. Ruta exacta: una versión nueva se agrega aquí junto con su archivo.
    '/morphiqpos/assets/app/Morphiq-POS-1.0.2.apk',
  ],
};

const COOKIE = '__Host-morphiq-gate';

/** ¿Trae la petición una cookie de acceso vigente y bien firmada? (misma firma que gateCookie en api/_lib/lab.js) */
export function hasAccess(cookieHeader, root) {
  if (!root) return false;
  const raw = String(cookieHeader || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!raw) return false;
  const [exp, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  const key = createHash('sha256').update(`morphiq-lab:gate:${root}`).digest();
  const good = Buffer.from(createHmac('sha256', key).update(String(exp)).digest('base64url')), got = Buffer.from(sig);
  return good.length === got.length && timingSafeEqual(good, got);
}

export default function middleware(request) {
  // La carta de una mesa la abre el cliente, sin el código del sitio: sólo si aquí se encendió.
  if (process.env.PORTAL_ABIERTO === '1' && /^\/m\/[\w-]{8,64}$/.test(new URL(request.url).pathname)) return next();
  // La tarjeta de un cliente, igual y con el mismo permiso: el enlace de esa tarjeta lo comprueba el servidor.
  if (process.env.PORTAL_ABIERTO === '1' && new URL(request.url).pathname === '/t') return next();
  if (process.env.RESERVAS_ABIERTAS === '1' && /^\/r\/[a-z0-9-]{4,40}$/.test(new URL(request.url).pathname)) return next();
  const root = process.env.LAB_KEY || process.env.BLOB_READ_WRITE_TOKEN || '';
  if (hasAccess(request.headers.get('cookie'), root)) return next();
  return rewrite(new URL('/gate', request.url), { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
