// Lo que comparten las pruebas de las reservaciones en línea: un negocio de mentira, su reloj y quien pide.
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')

/** Arma los módulos que se piden (rutas desde `src`) y los trae juntos. */
export async function trae(modulos) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'reservas-linea-'))
  const outfile = path.join(dir, 'm.mjs')
  await build({
    stdin: { contents: modulos.map((m) => `export * from '~/${m}'`).join(';'), resolveDir: SRC, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, define: { __MOTOR__: 'false', __LOGOS__: '[]' }, loader: { '.webp': 'empty', '.png': 'empty' }, jsx: 'automatic', logLevel: 'error',
  })
  const m = await import(pathToFileURL(outfile).href)
  return { m, tira: () => rm(dir, { recursive: true, force: true }) }
}

export const ZONA = 'America/Mexico_City'
/** Jueves 24 de diciembre de 2026, 12:00 en México. */
export const JUEVES = Date.UTC(2026, 11, 24, 18, 0)

const mesa = (id, zona, sillas, x, forma = 'redonda') => ({ id, nombre: id.slice(1), zona, forma, sillas, x, y: 10, w: 10, h: 10 })
export const PLANO = {
  pisos: [{ id: 'p1', nombre: 'Piso 1', alto: 62 }],
  zonas: [
    { id: 'salon', nombre: 'Salón', piso: 'p1', barra: false, x0: 0, y0: 0, x1: 60, y1: 62 },
    { id: 'terraza', nombre: 'Terraza', piso: 'p1', barra: false, x0: 62, y0: 0, x1: 100, y1: 40 },
    { id: 'barra', nombre: 'Barra', piso: 'p1', barra: true, x0: 62, y0: 50, x1: 100, y1: 62 },
  ],
  mesas: [mesa('m1', 'salon', 2, 10), mesa('m2', 'salon', 4, 25), mesa('m3', 'salon', 4, 40), mesa('m4', 'salon', 8, 52, 'larga'), mesa('m5', 'terraza', 4, 70), mesa('m6', 'terraza', 2, 85), mesa('m7', 'barra', 1, 70, 'banco')],
}

/** Un servidor de ejemplo con el reloj, el azar y quien pide a la mano. */
export function negocio(m, cambios = {}, { plano = PLANO, ahora = JUEVES, publicada = 'publicada' } = {}) {
  const t = {
    ahora,
    base: m.BASE_VACIA,
    serie: 0,
    ajustes: { ...m.ajustesDeFabrica('llegan'), semana: m.semanaIgual({ desde: 13 * 60, hasta: 23 * 60 }), enLinea: 100, maxPersonas: 8, ...cambios },
    publicada,
    piso: [],
    retos: new Set(),
  }
  const ctx = () => ({
    ahora: t.ahora, pared: m.paredDe(t.ahora, ZONA), zona: ZONA, ajustes: t.ajustes, publicacion: { estado: t.publicada, enlace: 'tizne' }, plano, piso: t.piso,
    azar: (n) => Uint8Array.from({ length: n }, () => (t.serie = (t.serie * 1103515245 + 12345) & 0x7fffffff) >> 16 & 255),
    reto: (r) => r !== 'robot',
  })
  t.ctx = ctx
  /** Manda una acción y guarda cómo queda. */
  t.haz = (nombre, quien, datos) => {
    const { base, sale } = m[nombre](t.base, ctx(), quien, datos)
    t.base = base
    return sale
  }
  t.lee = (nombre, datos) => m[nombre](t.base, ctx(), datos)
  t.quien = (red = 'red-1', aparato = null) => ({ red, aparato })
  /** Alguien que ya comprobó su teléfono. */
  t.comprobado = (telefono, red = `red-${telefono}`) => {
    const quien = t.quien(red)
    const e = t.haz('mandaCodigo', quien, { telefono, reto: 'bien', intento: `c-${telefono}-${t.ahora}` })
    if (!e.ok) return e
    const c = t.haz('compruebaCodigo', quien, { envio: e.envio, codigo: e.ejemplo })
    return { ...quien, aparato: c.aparato }
  }
  t.pedido = (mas = {}) => ({ intento: `i-${++t.intentos}`, personas: 2, dia: '2026-12-26', min: 20 * 60 + 30, lugar: null, nombre: 'Ana Ejemplo', respuestas: {}, ...mas })
  t.intentos = 0
  t.aparta = (quien, mas) => t.haz('aparta', quien, t.pedido(mas))
  return t
}
/** Teléfonos inventados: el 55 5550 01xx no es de nadie. */
export const tel = (n) => `555550${String(100 + n).padStart(4, '0')}`
