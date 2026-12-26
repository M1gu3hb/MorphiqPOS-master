// Lo que comparten las pruebas de la tarjeta de cliente frecuente: empaquetar un módulo sin navegador y un negocio de ejemplo con reloj propio.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

export const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')

/** `{ l: '~/fidelidad/datos/libro' }` → los módulos ya importados, y `fin` para limpiar. */
export async function trae(modulos) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fidelidad-'))
  const outfile = path.join(dir, 'm.mjs')
  const contents = Object.entries(modulos).map(([k, de]) => `export * as ${k} from '${de}'`).join('\n')
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, jsx: 'automatic', define: { __LOGOS__: '[]' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.css': 'empty' }, logLevel: 'silent', banner: { js: "import{createRequire as TRAE}from'node:module';const require=TRAE(import.meta.url);" } })
  return { ...(await import(pathToFileURL(outfile).href)), fin: () => rm(dir, { recursive: true, force: true }) }
}

export const DUENA = { id: 'maydana', rol: 'duena' }
export const CAJA = { id: 'miguel', rol: 'caja' }
export const MESERA = { id: 'itzel', rol: 'mesero' }
export const COCINA = { id: 'tomas', rol: 'cocina' }
export const MINUTO = 60_000
export const DIA = 86_400_000
/** Un mediodía cualquiera, para que sumar minutos no cambie de día. */
export const HOY = new Date(2026, 5, 10, 12).getTime()
