// Candado del laboratorio. La librería, la portada del experimento y el editor sólo se muestran a quien ya
// escribió el código de acceso en este dispositivo; a los demás se les sirve la pantalla de acceso (/gate).
//
// Los enlaces compartidos (/3d-may-effect/<nombre>) NO están en `matcher`: no pasan por aquí y siguen públicos.
// Experimento nuevo → añade aquí sus páginas privadas.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { next, rewrite } from '@vercel/functions';

export const config = {
  runtime: 'nodejs',
  matcher: [
    '/', '/index', '/index.html', '/experiments.json',
    '/pet', '/pet/', '/pet/index', '/pet/index.html', '/pet/assets/morfi.apk', '/pet/assets/morfi.exe',
    '/3d-may-effect', '/3d-may-effect/', '/3d-may-effect/index', '/3d-may-effect/index.html',
    '/3d-may-effect/lab', '/3d-may-effect/lab/', '/3d-may-effect/lab.html',
    // Liquid Animations: una sola página (SPA) que sirve también /liquid/<sección> (reescritura en vercel.json).
    // Sólo un segmento: sus archivos (/liquid/js/…, /liquid/css/…, /liquid/assets/…) no pasan por aquí.
    '/liquid', '/liquid/', '/liquid/index', '/liquid/index.html', '/liquid/:page',
    // Morphiq POS: igual que Liquid, una sola página que sirve también /morphiqpos/<sección>.
    '/morphiqpos', '/morphiqpos/', '/morphiqpos/index', '/morphiqpos/index.html', '/morphiqpos/:page',
    // La APK firmada de Morphiq POS: igual que la de /pet, sólo con acceso. Ruta exacta (sin patrón): una versión
    // nueva se agrega aquí junto con su archivo en assets/app/.
    '/morphiqpos/assets/app/Morphiq-POS-1.0.2.apk',
    // El nombre de antes (/aura): vercel.json lo redirige a /morphiqpos; si una petición llega aquí, pasa por el
    // mismo candado y sólo con acceso se redirige (ver abajo).
    '/aura', '/aura/', '/aura/index', '/aura/index.html', '/aura/:page',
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

/** /aura y /aura/<sección> → la misma pantalla en /morphiqpos (con su consulta). `null` si no es una ruta vieja. */
export function rutaNueva(url) {
  const u = new URL(url);
  if (!/^\/aura(\/|$)/.test(u.pathname)) return null;
  u.pathname = u.pathname.replace(/^\/aura/, '/morphiqpos').replace(/\/index(\.html)?$/, '').replace(/\/$/, '') || '/morphiqpos';
  return u;
}

export default function middleware(request) {
  const root = process.env.LAB_KEY || process.env.BLOB_READ_WRITE_TOKEN || '';
  if (hasAccess(request.headers.get('cookie'), root)) {
    const nueva = rutaNueva(request.url);
    return nueva ? Response.redirect(nueva, 308) : next();
  }
  return rewrite(new URL('/gate', request.url), { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
