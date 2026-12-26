// Con un menú abierto, lo que llega del servidor espera a que se cierre; el que enseña justo eso, no.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { aparato, pantallaConMotor } from './conexion-motor.mjs'

let pantalla, menuQueDetiene, dedo
before(async () => {
  pantalla = await pantallaConMotor(`export { menuQueDetiene } from '~/site/datos/menu-abierto'
    export { dedo } from '~/site/datos/dedo'`)
  ;({ menuQueDetiene, dedo } = await pantalla.abrir(aparato('Caja', {})))
})
after(() => pantalla.cerrar())
const menu = (alDia) => ({ querySelector: (que) => (que === '[data-al-dia]' && alDia ? {} : null) })
const pagina = (...menus) => ({ querySelectorAll: () => menus })

test('sin menús, nada espera', () => assert.equal(menuQueDetiene(pagina()), false))
test('un menú abierto detiene lo que llega', () => assert.equal(menuQueDetiene(pagina(menu(false))), true))
test('«¿Qué se cobra?» se queda al día: la mesa que apenas pidió ya se puede tocar', () => assert.equal(menuQueDetiene(pagina(menu(true))), false))
test('con los dos abiertos, manda el que detiene', () => assert.equal(menuQueDetiene(pagina(menu(true), menu(false))), true))

test('el toque que manda un menú al abrirse no es un dedo: lo que llega no se queda esperando', () => {
  let hora = 10_000
  const d = dedo(() => hora)
  assert.equal(d.puesto(), false)
  d.toca({ type: 'pointerdown', isTrusted: true })
  hora += 60_000
  assert.equal(d.puesto(), true, 'mientras no suelte, sigue puesto')
  d.toca({ type: 'pointerup', isTrusted: true })
  d.toca({ type: 'pointerdown', isTrusted: false }) // El del menú de vidrio, ya con el dedo levantado.
  assert.equal(d.puesto(), true, 'recién soltado, se le da un momento')
  hora += 1300
  assert.equal(d.puesto(), false)
  assert.equal(d.toques(), 2, 'y no cuenta como que alguien está usando la pantalla')
})
