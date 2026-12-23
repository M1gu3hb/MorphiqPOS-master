// Construye MorphiqPOS en dist/ y junta el motor para api/motor (packages/app/dist/).
// Convención por experimento (experiments/<slug>/):
//   meta.json                 ficha del experimento (sin ella no se publica: así viaja el kit de vidrio)
//   *.html                    páginas → dist/<slug>/
//   assets/                   archivos estáticos → dist/<slug>/assets/
//   src/pages/*.{js,ts,tsx}   módulos de página (ESM, con código compartido) → dist/<slug>/js/
//   src/aparte/*.tsx          páginas con su propio paquete: no comparten pedazos con las demás → dist/<slug>/js/
//   src/standalone/*.js       bundles autónomos (IIFE, todo incluido) → dist/<slug>/js/
//   src/styles/*.css          hojas con Tailwind CSS v4 (@import 'tailwindcss') → dist/<slug>/css/
//   src/banner.txt            (opcional) aviso que encabeza cada bundle de páginas: licencias de código ajeno
// TSX usa el JSX automático de React; `import x from './archivo?raw'` trae el texto de un archivo (para mostrar código).
//
// Variables útiles: LAB_DIST=/otra/carpeta construye ahí en vez de dist/ (para construir en paralelo sin pisarse) y
// LAB_ONLY=<slug> construye sólo ese experimento (más rápido al iterar).
import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { empaquetarMotor } from './motor-empaquetar.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const dist = process.env.LAB_DIST ? path.resolve(process.env.LAB_DIST) : path.join(root, 'dist');
const expDir = path.join(root, 'experiments');
const dev = process.argv.includes('--dev');
const only = process.env.LAB_ONLY || '';
// La dirección pública, para lo que exige una completa (la imagen al compartir). Vercel la da; en local, la del sitio.
const ORIGEN = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'morphiqpos-master.vercel.app'}`;
const PAGE = /\.(js|ts|tsx)$/;
const js = async (dir, re = /\.js$/) => (existsSync(dir) ? (await readdir(dir)).filter((f) => re.test(f) && !f.endsWith('.d.ts')).map((f) => path.join(dir, f)) : []);

// `?raw`: el contenido del archivo como texto (el código de una demo, tal cual, para enseñarlo bajo la demo).
const raw = {
  name: 'raw',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -'?raw'.length)), namespace: 'raw' }));
    b.onLoad({ filter: /.*/, namespace: 'raw' }, async (a) => ({ contents: await readFile(a.path, 'utf8'), loader: 'text' }));
  },
};

// Tailwind CSS v4 sin CLI: compila cada hoja de src/styles/ buscando clases en todo el experimento.
async function tailwind(dir, out) {
  const styles = path.join(dir, 'src/styles');
  const sheets = existsSync(styles) ? (await readdir(styles)).filter((f) => f.endsWith('.css')) : [];
  if (!sheets.length) return;
  const { compile, optimize } = await import('@tailwindcss/node');
  const { Scanner } = await import('@tailwindcss/oxide');
  await mkdir(path.join(out, 'css'), { recursive: true });
  for (const f of sheets) {
    const file = path.join(styles, f);
    const compiler = await compile(await readFile(file, 'utf8'), { base: styles, from: file, onDependency: () => {} });
    const sources = compiler.root === 'none' ? [] : compiler.root === null ? [{ base: dir, pattern: '**/*', negated: false }] : [{ ...compiler.root, negated: false }];
    const scanner = new Scanner({ sources: [...sources, ...compiler.sources] });
    const css = optimize(compiler.build(scanner.scan()), { file, minify: !dev }).code;
    await writeFile(path.join(out, 'css', f), css);
  }
}

export async function buildAll() {
  const t0 = Date.now();
  // La versión de este build: el commit en Vercel; en local, la hora (cada build del modo dev es otro).
  const BUILD = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 12) || `local-${t0.toString(36)}`;
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await cp(path.join(root, 'site'), dist, { recursive: true });

  // Los vectores de la marca que sí vinieron en site/brand/logo/: quien pinta el logo sólo pide los que están (sin 404).
  const logoDir = path.join(root, 'site/brand/logo');
  const LOGOS = existsSync(logoDir) ? (await readdir(logoDir)).filter((f) => f.endsWith('.svg')) : [];

  const list = [];
  for (const slug of (await readdir(expDir)).sort()) {
    const dir = path.join(expDir, slug);
    if (!(await stat(dir)).isDirectory() || !existsSync(path.join(dir, 'meta.json'))) continue;
    if (only && only !== slug) continue;
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'));
    list.push({ slug, ...meta });
    const out = path.join(dist, slug);
    await mkdir(path.join(out, 'js'), { recursive: true });
    // Del HTML se quita la etiqueta que pide un vector de marca que no vino: sin 404; al subir la carpeta, vuelve sola.
    const sinLogosQueFaltan = (html) => html.replace(/^<(?:link|img)\b[^>]*"\/brand\/logo\/([^"]+)"[^>]*>\n/gm, (t, f) => (LOGOS.includes(f) ? t : ''));
    for (const f of await readdir(dir)) if (f.endsWith('.html')) await writeFile(path.join(out, f), sinLogosQueFaltan(await readFile(path.join(dir, f), 'utf8')).replaceAll('__ORIGEN__', ORIGEN));
    if (existsSync(path.join(dir, 'assets'))) await cp(path.join(dir, 'assets'), path.join(out, 'assets'), { recursive: true });
    const bannerFile = path.join(dir, 'src/banner.txt');
    const banner = existsSync(bannerFile) ? { js: `/*!\n${(await readFile(bannerFile, 'utf8')).trim().replace(/\*\//g, '* /')}\n*/` } : undefined;
    const common = { bundle: true, minify: !dev, sourcemap: dev, target: 'es2020', logLevel: 'warning', loader: { '.png': 'dataurl', '.webp': 'dataurl' }, legalComments: 'none', jsx: 'automatic', plugins: [raw], define: { __LOGOS__: JSON.stringify(LOGOS), __MOTOR__: JSON.stringify(process.env.MOTOR === '1') } }; // __MOTOR__: la pantalla contra el servidor (MOTOR=1); sin él, el restaurante de ejemplo de siempre
    const pages = await js(path.join(dir, 'src/pages'), PAGE);
    if (pages.length) await build({ ...common, banner, entryPoints: pages, outdir: path.join(out, 'js'), format: 'esm', splitting: true, chunkNames: 'chunk-[hash]' });
    for (const entry of await js(path.join(dir, 'src/aparte'), PAGE)) await build({ ...common, entryPoints: [entry], outdir: path.join(out, 'js'), format: 'esm', splitting: true, chunkNames: `chunk-${path.parse(entry).name}-[hash]` });
    for (const entry of await js(path.join(dir, 'src/standalone'))) await build({ ...common, entryPoints: [entry], outfile: path.join(out, 'js', path.basename(entry)), format: 'iife', define: { ...common.define, 'import.meta.url': JSON.stringify(`${ORIGEN}/${slug}/js/`), __BUILD__: JSON.stringify(BUILD) } }); // un IIFE no tiene import.meta: sin esto, las librerías que lo leen al cargar rompen el bundle. __BUILD__: la versión del build (el service worker de morphiqpos la lleva para que cada publicación lo reemplace)
    await tailwind(dir, out);
  }
  list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  await writeFile(path.join(dist, 'experiments.json'), JSON.stringify(list, null, 2));
  await empaquetarMotor();
  console.log(`✓ ${list.length} experimento(s) en ${Date.now() - t0} ms`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await buildAll();
