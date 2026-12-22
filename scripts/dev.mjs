// Servidor local: construye y sirve dist/ con las mismas URL limpias y reescrituras que Vercel.
// Las funciones de /api también corren aquí, con las variables de entorno de la terminal.
import http from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { watch } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildAll, dist } from './build.mjs';
import gate, { config as gateConfig } from '../middleware.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4321);
const TYPES = { '.exe': 'application/octet-stream', '.apk': 'application/vnd.android.package-archive', '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' };
const vercel = JSON.parse(await readFile(path.join(root, 'vercel.json'), 'utf8'));
const rewrites = vercel.rewrites || [];
const redirects = vercel.redirects || [];
const headersFor = (p) => Object.fromEntries((vercel.headers || []).filter((h) => new RegExp('^' + h.source + '$').test(p)).flatMap((h) => h.headers.map((x) => [x.key.toLowerCase(), x.value]))); // mismas cabeceras que producción (incluida la CSP)
const toRe = (src) => new RegExp('^' + src.replace(/:[a-z]+/gi, '[^/]+') + '$');
const gated = gateConfig.matcher.map(toRe); // mismas rutas que el matcher de Vercel (incluidas las de un segmento, /:page)

await buildAll();
if (!process.argv.includes('--once')) {
  let timer;
  for (const d of ['experiments', 'site']) watch(path.join(root, d), { recursive: true }, () => { clearTimeout(timer); timer = setTimeout(() => buildAll().catch((e) => console.error(e.message)), 150); });
}

// Ejecuta una función de /api como lo hace Vercel: req.query y req.body ya interpretados.
async function runApi(req, res, url) {
  let file = path.join(root, url.pathname + '.js');
  if (!file.startsWith(path.join(root, 'api')) || url.pathname.includes('/_')) return false;
  const params = {};
  try { await stat(file); } catch (_) {
    // Como en Vercel: api/motor/[accion].js atiende /api/motor/<lo que sea> y lo recibe en req.query.accion.
    const dinamica = (await readdir(path.dirname(file)).catch(() => [])).find((f) => /^\[\w+\]\.js$/.test(f));
    if (!dinamica) return false;
    params[dinamica.slice(1, -4)] = path.basename(url.pathname);
    file = path.join(path.dirname(file), dinamica);
  }
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  req.query = { ...Object.fromEntries(url.searchParams), ...params };
  try { req.body = raw && /json/.test(req.headers['content-type'] || '') ? JSON.parse(raw) : raw || undefined; } catch (_) { req.body = undefined; }
  const mod = await import(pathToFileURL(file).href);
  await mod.default(req, res);
  return true;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  try {
    if (p.startsWith('/api/')) {
      if (await runApi(req, res, url)) return;
      res.writeHead(404, { 'content-type': 'application/json' }); return res.end('{"error":"No existe"}');
    }
    // Igual que Vercel: primero el archivo (con URL limpias) y sólo si no existe se aplican las reescrituras.
    const serve = async (q) => {
      for (const t of [q, q + '.html', path.posix.join(q, 'index.html')]) {
        const file = path.join(dist, t);
        if (!file.startsWith(dist)) return false;
        try { if ((await stat(file)).isFile()) { res.writeHead(200, { ...headersFor(p), 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(await readFile(file)); return true; } } catch (_) {}
      }
      return false;
    };
    // Las redirecciones de vercel.json van antes que todo (también antes del candado), como en Vercel.
    const rd = redirects.find((r) => toRe(r.source).test(p));
    if (rd) {
      const vals = p.match(new RegExp('^' + rd.source.replace(/:[a-z]+/gi, '([^/]+)') + '$')).slice(1);
      const dest = (rd.source.match(/:[a-z]+/gi) || []).reduce((d, n, i) => d.replace(n, vals[i]), rd.destination) + url.search;
      res.writeHead(rd.permanent ? 308 : 307, { location: dest }); return res.end();
    }
    // El candado (middleware.js) corre antes que los archivos, igual que en Vercel.
    if (gated.some((re) => re.test(p))) {
      const r = gate(new Request('http://localhost' + req.url, { headers: { cookie: req.headers.cookie || '' } }));
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { res.writeHead(r.status, { location: r.headers.get('location') }); return res.end(); }
      const to = r.headers.get('x-middleware-rewrite');
      if (to) { if (await serve(new URL(to).pathname)) return; }
    }
    if (await serve(p)) return;
    const rw = rewrites.find((r) => toRe(r.source).test(p));
    if (rw && (await serve(rw.destination))) return;
    res.writeHead(404, { ...headersFor(p), 'content-type': 'text/html; charset=utf-8' }); res.end(await readFile(path.join(dist, '404.html')).catch(() => '404'));
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
    res.end('{"error":"Error interno"}');
  }
}).listen(port, () => console.log(`MorphiqPOS → http://localhost:${port}`));
