import { enCocina, type Comanda } from '~/data/cocina'
import { comoSeDice } from '~/data/dicho'
import { platillo } from '~/data/menu'
import { callar, decir } from '~/sonido/voz'

import { alCambiarEstaciones, cocinaGuardada } from './estaciones'
import { miEstacion, TODO } from './mi-estacion'
import { rutaActual } from './router'
import { alCambiarSesion, nombreDeMesa, sesion } from './sesion'

// ESTE APARATO LEE LAS COMANDAS, si así se dejó en Configuración → Cocina → Voz. Sólo con Cocina abierta: cada una al llegar
// y, si se pidió, otra vez al atrasarse. Lo que ya estaba al abrir no se lee.

const CADA = 5000

/** Lo de esta estación; sin estación elegida, todo. */
const suyas = (c: Comanda) => c.piezas.filter((p) => !p.hecha && (miEstacion() === TODO || p.estacion === miEstacion()))
const loQueSeOye = (c: Comanda) => comoSeDice(nombreDeMesa(c.mesa), suyas(c).map((p) => ({ cuantos: p.cantidad, nombre: platillo(p.platillo).nombre, detalle: p.detalle })))

export function arrancarVozDeCocina() {
  const llegadas = new Set<string>()
  const tardes = new Set<string>()
  const vaTarde = (c: Comanda) => Date.now() - c.entro >= cocinaGuardada().roja * 60_000
  // Lo de antes de abrir se da por oído.
  for (const c of sesion().cocina) {
    if (c.llego !== undefined) llegadas.add(c.id)
    if (vaTarde(c)) tardes.add(c.id)
  }
  function oir() {
    const { lee, avisa } = cocinaGuardada()
    const aqui = lee && rutaActual() === 'cocina'
    for (const c of sesion().cocina) {
      if (!enCocina(c)) continue
      const mia = suyas(c).length > 0
      if (!llegadas.has(c.id)) {
        llegadas.add(c.id)
        if (aqui && mia) decir(loQueSeOye(c))
      }
      if (!tardes.has(c.id) && vaTarde(c)) {
        tardes.add(c.id)
        if (aqui && mia && avisa) decir(`${comoSeDice(nombreDeMesa(c.mesa), [])} Va atrasada.`)
      }
    }
  }
  const sinSesion = alCambiarSesion(oir)
  const sinEstaciones = alCambiarEstaciones(() => cocinaGuardada().lee || callar())
  const reloj = window.setInterval(oir, CADA)
  return () => {
    sinSesion()
    sinEstaciones()
    window.clearInterval(reloj)
  }
}
