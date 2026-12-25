// El punto de venta de verdad, en memoria, con su libro de reservas en línea. Cada ventana empieza de cero.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const LIBRO = 'morphiqpos-reservas-libro'

/** Lo que se guarda en el navegador. */
export const cajon = new Map()
globalThis.localStorage = { getItem: (k) => cajon.get(k) ?? null, setItem: (k, v) => void cajon.set(k, String(v)), removeItem: (k) => void cajon.delete(k), key: (i) => [...cajon.keys()][i] ?? null, get length() { return cajon.size } }
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} }
/** Lo que la pantalla le pide al navegador y aquí no importa. */
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, construct: () => nada, set: () => true, deleteProperty: () => true })
Object.assign(globalThis, { document: nada, window: globalThis, addEventListener() {}, removeEventListener() {}, matchMedia: () => nada, location: { pathname: '/morphiqpos/mesas', search: '', hash: '' } })

const contents = `
  export * from '~/site/sesion'
  export * from '~/site/libro-en-linea'
  export { poner } from '~/site/datos/estado'
  export { quitarAnticipo } from '~/site/anticipo-en-la-cuenta'
  export { abreLaMesa } from '~/portal/pedido'
  export { MAPA_DE_SIEMPRE } from '~/data/mapa'
  export { conPermiso } from '~/ui/mesas/permiso'
  export { porRegresar } from '~/ui/mesas/en-linea'
  export { partesDeCorte } from '~/ui/papeles'
  export { dineroDe } from '~/reservar/datos/base'
  export * as S from '~/reservar/datos/servidor'
  export { abreLibro } from '~/reservar/datos/aparato'
  export { entornoDeMuestra } from '~/reservar/datos'
`
const dir = await mkdtemp(path.join(os.tmpdir(), 'reservas-ventana-'))
const outfile = path.join(dir, 'm.mjs')
await build({
  stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, jsx: 'automatic', logLevel: 'error',
  alias: { '~': SRC, '@': path.join(SRC, '../../liquid/src') }, define: { __MOTOR__: 'false', __LOGOS__: '[]' }, loader: { '.png': 'empty', '.webp': 'empty', '.css': 'empty', '.glb': 'empty', '.woff2': 'empty' },
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
})
export const tira = () => rm(dir, { recursive: true, force: true })
/** Lo que tardan en ponerse de acuerdo las mesas y el libro. */
export const espera = (ms = 40) => new Promise((si) => setTimeout(si, ms))

let serie = 0
export async function ventana({ publicada = 'publicada', ajustes = { elige: 'mapa' }, libro = null, cuida = true } = {}) {
  cajon.clear()
  if (publicada) cajon.set('morphiqpos-reservas', JSON.stringify({ publicacion: { estado: publicada, enlace: 'tizne' }, ajustes }))
  if (libro) cajon.set(LIBRO, JSON.stringify(libro))
  const m = await import(`${pathToFileURL(outfile).href}?v=${++serie}`)
  if (cuida) await m.cuidaElLibro()
  const v = { m }
  v.base = () => JSON.parse(cajon.get(LIBRO))
  v.r = (nombre) => v.base().reservas.find((x) => x.nombre === nombre)
  v.mesa = (n) => m.sesion().mesas.find((x) => x.n === n)
  v.idDe = (n) => m.MAPA_DE_SIEMPRE.mesas.find((x) => x.n === n).id
  v.nDe = (r) => m.mesaDelLibro({ mesa: { id: r.mesa } })
  v.libre = (sillas = 1, menos = []) => m.sesion().mesas.find((x) => x.estado === 'libre' && x.sillas >= sillas && !menos.includes(x.n))?.n
  /** En centavos: el anticipo que trae cada cuenta. */
  v.anticipos = () => Object.fromEntries(Object.entries(m.sesion().anticipos ?? {}).map(([n, a]) => [n, a.monto]))
  /** Como la enseña el libro. */
  v.del = (nombre) => {
    const l = m.abreLibro({ entorno: m.entornoDeMuestra() })
    const r = v.r(nombre)
    return l.lee(m.S.libro, { dia: r.dia, completo: true }).find((x) => x.id === r.id)
  }
  /** Qué hora es en el libro, en minutos. */
  v.ahora = () => m.abreLibro({ entorno: m.entornoDeMuestra() }).ctx().pared.min
  /** Escribe en el libro como si lo hiciera la página, desde otra pestaña. */
  v.escribe = async (f) => {
    cajon.set(LIBRO, JSON.stringify(f(v.base())))
    m.poner({ ...m.sesion() })
    await espera()
  }
  v.cambia = (nombre, mas) => v.escribe((b) => ({ ...b, reservas: b.reservas.map((x) => (x.nombre === nombre ? { ...x, ...mas } : x)) }))
  /** «Grupo Ejemplo» (6 personas, $600 ya pagados), esperando en su mesa. */
  v.grupo = async () => {
    const n = v.nDe(v.r('Grupo Ejemplo'))
    if (v.mesa(n).estado !== 'reservada') {
      m.liberarMesa(n)
      await espera()
    }
    return n
  }
  return v
}
