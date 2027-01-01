// La pantalla del personal (src/fidelidad/personal/atiende.ts): dos toques, una sola suma, y para canjear sin su código, gerencia.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { pathToFileURL } from 'node:url'

import { build } from 'esbuild'

import { CAJA, DUENA } from './fidelidad-ayuda.mjs'
import { conGanchos, SRC } from './pantalla-viva.mjs'

let dir, m, a, viva, uno, cliente, dijo
const T = '~/fidelidad/datos'
before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), 'atender-'))
  const outfile = path.join(dir, 'm.mjs')
  const contents = `
    import { useSyncExternalStore, vivir } from 'react'
    import { useAtiende } from '~/fidelidad/personal/atiende'
    export * as A from '${T}/almacen'; export * as P from '${T}/puerta'; export * as C from '${T}/codigo'
    export const vive = (almacen, puerta, cuentaFija) => {
      const caja = {}
      function Pantalla() { const f = useSyncExternalStore(almacen.oye, almacen.foto); caja.a = useAtiende({ puerta, programa: f.estado.programa, cuentaFija }); return null }
      const v = vivir(Pantalla)
      return { a: () => (v.arbol(), caja.a), salir: v.salir }
    }`
  await build({
    stdin: { contents, resolveDir: SRC, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, alias: { '~': SRC }, jsx: 'automatic', define: { __LOGOS__: '[]', __MOTOR__: 'false' }, logLevel: 'silent',
    // Lo que no se prueba aquí (sonido, avisos, PIN) va de mentira y entero: así no se empaqueta media casa.
    plugins: [
      {
        name: 'de-mentira',
        setup(b) {
          b.onResolve({ filter: /^(~\/momentos|~\/ui\/aviso|\.\.\/usa)$/ }, (x) => ({ path: x.path, namespace: 'mentira' }))
          b.onLoad({ filter: /.*/, namespace: 'mentira' }, () => ({
            contents: `export const momento = (que) => globalThis.dijo.momentos.push(que)
              export const avisar = (x) => globalThis.dijo.avisos.push(x)
              export async function conPermiso(asunto, de, hace) {
                const r = await hace(null)
                if (r.ok || r.porque !== 'pide-permiso') return r
                globalThis.dijo.permisos.push(asunto)
                return globalThis.dijo.gerencia && hace(globalThis.dijo.gerencia)
              }`,
          }))
        },
      },
      conGanchos(),
    ],
  })
  m = await import(pathToFileURL(outfile).href)
})
after(() => rm(dir, { recursive: true, force: true }))

const cuenta = (folio, consumo = 45_000) => ({ folio, mesa: 'Mesa 4', cuando: Date.now() - 60_000, llevar: false, consumo, rebaja: 0, por: { tacos: consumo }, pase: `pase-${folio}-0123456789` })
const respira = async () => { for (let i = 0; i < 12; i++) await new Promise((si) => setTimeout(si, 1)) }
beforeEach(async () => {
  viva?.salir()
  dijo = globalThis.dijo = { momentos: [], avisos: [], permisos: [], gerencia: null }
  const cosas = new Map()
  let n = 0
  let fila = Promise.resolve()
  uno = m.A.creaAlmacen({ disco: { getItem: (k) => cosas.get(k) ?? null, setItem: (k, v) => cosas.set(k, v), removeItem: (k) => cosas.delete(k) }, oye: () => () => {}, hayRed: () => true, ahora: () => Date.now(), id: () => `x${++n}`, candado: (_, f) => (fila = fila.then(f, f)) })
  const duena = m.P.puertaDelNegocio(uno, DUENA)
  await duena.guardar({ ...uno.foto().estado.programa, encendido: true, como: 'visitas' })
  const c = m.P.puertaDelCliente(uno)
  c.comprobado('5555501037')
  cliente = await c.alta({ nombre: 'Ana Ejemplo', intento: 'alta' })
  assert.ok(cliente.ok)
  const puerta = m.P.puertaDelNegocio(uno, CAJA)
  await puerta.anota(cuenta('P-1'))
  viva = m.vive(uno, puerta)
  a = viva.a
})
const suCodigo = async () => {
  const t = uno.foto().estado.tarjetas.find((x) => x.telefono === '5555501037')
  return m.C.textoDe(t, Date.now())
}

test('dos toques: leer su código y sumar su cuenta', async () => {
  assert.equal(await a().lee(await suCodigo()), null)
  assert.equal(a().mia.nombre, 'Ana Ejemplo')
  assert.equal(a().cuenta.folio, 'P-1')
  await a().sumar()
  assert.equal(a().mia.avance.saldo, 1)
  assert.match(dijo.avisos[0].titulo, /Ana Ejemplo: 1 visita más/)
})
test('el lector de mano escribe el código en el campo y se lee solo', async () => {
  a().setTexto((await suCodigo()).toLowerCase())
  a()
  await respira()
  assert.equal(a().mia?.nombre, 'Ana Ejemplo')
  assert.equal(a().texto, '')
})
test('dos toques seguidos en «Sumar» suman una vez', async () => {
  await a().lee(await suCodigo())
  const x = a()
  await Promise.all([x.sumar(), x.sumar()])
  assert.equal(a().mia.avance.saldo, 1)
})
test('lo que se deshace desde el aviso se quita de la tarjeta', async () => {
  await a().lee(await suCodigo())
  await a().sumar()
  dijo.avisos[0].accion.alHacer()
  await respira()
  assert.equal(a().mia.avance.saldo, 0)
})
test('un código que ya no sirve se dice, y no deja a nadie en la mano', async () => {
  const viejo = m.C.textoDe(uno.foto().estado.tarjetas.find((x) => x.telefono === '5555501037'), Date.now() - 300_000)
  assert.ok(await a().lee(await viejo))
  assert.equal(a().mia, null)
  assert.ok(a().error)
})
test('buscado por teléfono, entregar el premio pide a gerencia; si se arrepiente, no pasa nada', async () => {
  const puerta = m.P.puertaDelNegocio(uno, DUENA)
  a().setTexto('1037')
  a().elige(a().encontradas[0])
  const id = a().mia.id
  // Hasta el primer premio, a mano y con gerencia.
  const falta = uno.foto().estado.programa.visitas.premios.map((p) => p.en).sort((x, y) => x - y)[0]
  for (let i = 0; i < falta; i++) assert.ok((await puerta.aMano({ tarjeta: id, cuanto: 1, motivo: 'Para la prueba', intento: `m${i}` }, DUENA)).ok, 'a mano')
  const premio = a().canjeables[0]
  assert.ok(premio)
  a().pideCanje(premio)
  await a().canjear()
  assert.equal(dijo.permisos.length, 1)
  assert.equal(a().canjeables.length, 1)
  dijo.gerencia = DUENA
  a().pideCanje(a().canjeables[0])
  await a().canjear()
  assert.equal(a().canjeables.length, 0)
  assert.equal(dijo.avisos.at(-1).detalle, 'Entregado')
})
