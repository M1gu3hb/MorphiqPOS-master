// Un aparato de mentira con sus pestañas y el punto de venta de verdad, para probar el portal sin navegador.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { build } from 'esbuild'

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator].bind([]) : k === 'getAttribute' || k === 'getElementById' ? () => null : nada), apply: () => nada, set: () => true })
let dir, serie = 0
export let m, t
let sueltan = []

/** Un aparato con varias pestañas: lo que una guarda, las demás lo oyen; los candados son de verdad. */
function aparato() {
  const [guardado, pestanas, candados] = [new Map(), new Set(), new Map()]
  const s = { guardado, hora: 1_000_000_000_000, id: 0, red: true, abiertos: new Set() }
  const { abiertos } = s
  /** `suyo`: lo que esa pestaña ya traía (recargarla, o que el teléfono la reviva). */
  s.entorno = (suyo = new Map()) => {
    const oyen = new Set()
    pestanas.add(oyen)
    const caja = (g, avisa) => ({ getItem: (k) => g.get(k) ?? null, setItem: (k, v) => { g.set(k, String(v)); if (avisa) for (const p of pestanas) if (p !== oyen) for (const f of p) f(k) }, removeItem: (k) => { g.delete(k); if (avisa) for (const p of pestanas) if (p !== oyen) for (const f of p) f(k) } })
    return {
      disco: caja(guardado, true), propio: caja(suyo, false), oye: (f) => (oyen.add(f), () => oyen.delete(f)), hayRed: () => s.red, oyeRed: () => () => {}, ahora: () => s.hora,
      candado: (n, hacer) => { const va = (candados.get(n) ?? Promise.resolve()).then(hacer); candados.set(n, va.catch(() => {})); return va },
      tomados: async () => new Set([m.CANDADO_POS, ...abiertos]), retiene: (n) => void abiertos.add(n), id: () => `i${++s.id}`,
    }
  }
  return s
}
/** Que terminen de pasarse todo. */
export const pasa = async () => { for (let k = 0; k < 60; k++) await Promise.resolve(); await new Promise((si) => setImmediate(si)) }
export const abrePOS = async () => { m = await import(`${pathToFileURL(path.join(dir, 'm.mjs')).href}?v=${++serie}`) }
export const entra = async () => { const f = m.arrancaEntrada(t.entorno()); sueltan.push(f); await pasa(); return f }
/** Alguien lee el código: es una pestaña nueva. Con `suyo`, es la misma de antes, recargada. */
export const telefono = async (n, suyo = new Map()) => { const p = Object.assign(m.creaAparato({ mesa: n, entorno: t.entorno(suyo) }), { suyo }); await p.lista; await pasa(); return p }
export const mesa = (n) => m.sesion().mesas.find((x) => x.n === n)
export const libre = () => m.sesion().mesas.find((x) => x.estado === 'libre').n
/** Una mesa recién abierta, con su teléfono y el punto de venta escuchando. */
export async function sentados() {
  const n = libre()
  m.abrirMesa(n, 2, 0)
  await entra()
  const p = await telefono(n)
  return { n, p, lineas: () => m.lineasDe(m.sesion(), n) }
}
export const suma = (p, platillo, mas = {}) => p.hacer({ que: 'sumar', platillo, cantidad: 1, opciones: {}, ...mas })
export const pide = async (p, ...platillos) => {
  for (const x of platillos) assert.equal(await (Array.isArray(x) ? suma(p, x[0], x[1]) : suma(p, x)), null)
  assert.equal(await p.hacer({ que: 'pedir' }), null)
  await pasa()
}
export const manda = async (n) => { const c = m.enviarACocina(n); m.llegoComanda(c.id); await pasa(); return c.id }
export const totalDe = (p) => { const f = p.foto(); return m.cuentaDelPortal(f, f.yo, null, f.carta).total }
export const enCaja = (n) => Math.round(m.cuentaDe(m.sesion(), n) * 100)

/** Lo que va antes y después de cada prueba. */
export function prepara() {
before(async () => {
  globalThis.document = globalThis.window = nada
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
  dir = await mkdtemp(path.join(os.tmpdir(), 'portal-entrada-'))
  const contents = `export * from '~/site/sesion'; export * from '~/portal/entrada'; export * from '~/portal/pedido'; export { creaAparato } from '~/portal/datos/aparato'; export { MESAS_DE_MUESTRA } from '~/portal/datos/ejemplo'; export { cobrarParte, cobroDe } from '~/site/cobro'; export * as cobro from '~/site/cobro'
    export * from '~/portal/datos/almacen'; export * from '~/portal/datos/codigos'; export * from '~/portal/pos/propina'; export { pasoDe } from '~/portal/pos/mesas'; export * from '~/portal/datos/opiniones'; export * as carta from '~/site/carta'; export { enQueVa, loQueCambio, loQuePasa } from '~/portal/textos'; export { SALON_INICIAL } from '~/data/salon'; export { cuentaDe as cuentaDelPortal } from '~/portal/datos/cuenta'
    export { direccionDeMesa, mesaDelCodigo } from '~/site/qr'; export * as codigos from '~/site/codigos-mesas'; export * as mapa from '~/site/mapa'; export { direccionDeLlave, mesaDeLlave } from '~/data/llaves'; export { abrePuerta } from '~/portal/datos'; export { partesDeComanda } from '~/ui/papeles'; export { cartaViva, GRUPOS, resumenDe } from '~/data/menu'; export { guardarVenta, ventaGuardada } from '~/site/venta-guardada'; export { CLAVE_DE_VENTAS, VENTA_DE_FABRICA } from '~/data/ventas'
    export { PideLaMesa } from '~/ui/mesas/pide-la-mesa'; export { SeAcaboYaCobrado } from '~/ui/mesas/ya-cobrado'; export { NadieLoMando } from '~/ui/cobro/nadie-lo-mando'; export { Valorar } from '~/portal/valorar'; export * as almacen from '~/site/almacen'; export * as llevar from '~/site/llevar'; export { cuentaDe as cuentaDeBolsa } from '~/data/llevar'; export { createElement } from 'react'; export { renderToStaticMarkup } from 'react-dom/server'`
  await build({ stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: path.join(dir, 'm.mjs'), alias: { '~': SRC }, loader: { '.png': 'dataurl', '.webp': 'dataurl' }, jsx: 'automatic', logLevel: 'error', define: { __LOGOS__: '[]', __MOTOR__: 'false' }, banner: { js: "import { createRequire as traer } from 'node:module'; const require = traer(import.meta.url);" } })
})
beforeEach(async () => {
  sueltan.forEach((f) => f())
  sueltan = []
  t = aparato()
  await abrePOS()
})
after(async () => {
  sueltan.forEach((f) => f())
  for (const k of ['document', 'window', 'localStorage']) delete globalThis[k]
  await rm(dir, { recursive: true, force: true })
})
}
/** Cierra una ventana del punto de venta, o todas. */
export const suelta = (k) => (k === undefined ? sueltan : [sueltan[k]]).forEach((f) => f())
/** La cuenta que le toca a ese código, como está guardada. */
export const guardada = (n) => JSON.parse(t.guardado.get(m.claveDeCuenta(m.cuentaDelCodigo(m.leeCodigos(t.entorno()), n))) ?? 'null')
