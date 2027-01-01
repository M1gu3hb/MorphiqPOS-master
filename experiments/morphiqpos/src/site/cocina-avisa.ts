import { Alert02Icon, Dish01Icon, Notification01Icon } from '@hugeicons/core-free-icons'

import { faseDeComanda, type Comanda } from '~/data/cocina'
import { esDeLlevar } from '~/data/llevar'
import { MESEROS } from '~/data/restaurante'
import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'
import { mostrarRonda, rondaALaVista, rondaEnSuLista } from '~/ui/vuelta-cocina'

import { deQuien, quienAtiende } from './comanda-dice'
import { aQuienSeAvisa } from './datos/avisos'
import type { Fase } from './idavuelta'
import { personaActual } from './persona'
import { pedidoDe, traerAlFrente } from './llevar'
import { enPapeles, miEstacion, TODO } from './mi-estacion'
import { pedirMesa } from './qr'
import { hrefDe, navegar, rutaActual } from './router'
import { puede } from './routes'
import { laMesa } from './nombres'
import { alCambiarSesion, nombreDeMesa, reintentarEnvio, sesion } from './sesion'

// LO QUE ESTE APARATO HACE CUANDO COCINA CONTESTA. La comanda cambia en la sesión; aquí se decide a quién se le
// dice y cómo: con el sonido, la vibración y el fondo de su momento, y con un aviso sólo si no lo está viendo ya.
//
// · Llegó a cocina: un sonido quedo desde el receptor del recorrido. Sin aviso: se ve en la comanda.
// · No llegó: suena a error. Si la comanda no está a la vista, un aviso con «Reintentar».
// · Lista para servir: el momento grande (sonido, vibración y la luz cálida del pase). Si su recorrido no está a
//   la vista, un aviso con «Ver mesa». Sólo a quien la sigue: quien la mandó, o la mesera de esa mesa (o todos, si no es de nadie).
// · Con el motor, además, manda lo que el negocio eligió en Avisos y sonido: a nadie, o a todos los meseros.
// · En la pantalla de Cocina, lo que entra suena y se anuncia como «Entra comanda». En una estación, sólo si trae algo suyo.

const piezas = (c: Comanda) => {
  const n = c.piezas.reduce((s, p) => s + p.cantidad, 0)
  return n === 1 ? '1 pieza' : `${n} piezas`
}

/** ¿Esta comanda la sigue quien está en este aparato? Quien la mandó desde aquí, o la mesera de esa mesa. Si nadie la atiende todavía (la abrió un comensal desde su celular), todos los meseros. */
export function esMia(c: Comanda) {
  const p = personaActual()
  if (!p || p.rol === 'cocina') return false
  if (c.propia) return true
  const suya = sesion().mesas.find((m) => m.n === c.mesa)?.mesero
  return p.rol === 'mesero' && suya !== undefined && (suya === p.mesero || !!MESEROS[suya]?.nadie)
}

/** ¿Se le avisa aquí que ya está lista? */
function meToca(c: Comanda) {
  const a = aQuienSeAvisa('lista')
  return a !== 'nadie' && (esMia(c) || (a === 'meseros' && personaActual()?.rol === 'mesero'))
}

function verMesa(n: number) {
  pedirMesa(n)
  navegar('mesas')
}

function verBolsa(n: number) {
  const p = pedidoDe(n)
  if (p) traerAlFrente(p.id)
  navegar('para-llevar')
}

export function arrancarAvisosDeCocina() {
  const fases = new Map<string, Fase>()
  const llegadas = new Set<string>()
  for (const c of sesion().cocina) {
    fases.set(c.id, faseDeComanda(c))
    if (c.llego !== undefined) llegadas.add(c.id)
  }

  return alCambiarSesion(() => {
    for (const c of sesion().cocina) {
      const fase = faseDeComanda(c)
      const antes = fases.get(c.id)
      fases.set(c.id, fase)
      const enCocinaAhora = rutaActual() === 'cocina'
      // Con el motor, lo que ya estaba llega un momento después de abrir: no es que acabe de entrar.
      if (c.deAntes && antes === undefined) {
        llegadas.add(c.id)
        continue
      }

      // Entra a cocina: lo oye quien está en Cocina.
      if (c.llego !== undefined && !llegadas.has(c.id)) {
        llegadas.add(c.id)
        const mia = miEstacion()
        if (enCocinaAhora && aQuienSeAvisa('comanda') !== 'nadie' && (mia === TODO || c.piezas.some((p) => p.estacion === mia))) {
          momento('comandaNueva', { x: 0.82, y: 0.12 })
          // La comanda entra por arriba a la derecha (donde aparece el aviso): de ahí sale la luz (fondo/reaccion.ts).
          // En la vista por estación llega como papel a su riel: el aviso taparía el pase.
          if (!enPapeles()) avisar({ titulo: `Entra comanda · ${c.bolsa ? deQuien(c) : nombreDeMesa(c.mesa)}`, detalle: [piezas(c), quienAtiende(c)].filter(Boolean).join(' · '), icono: Notification01Icon, fuera: { url: hrefDe('cocina'), etiqueta: `comanda-${c.id}` } })
        }
      }
      if (antes === fase || c.servida) continue
      const vista = rondaALaVista(c.id)

      if (c.propia && !c.envio && (antes === 'enviando' || antes === 'fallo')) {
        // Volvió la respuesta de cocina (aunque allá ya la hubieran empezado).
        momento('llego', { desde: vista?.querySelector('[data-rec-receptor]') })
      } else if (fase === 'fallo' && c.propia) {
        const sinRed = c.envio?.fallo === 'sinConexion'
        if (vista) momento('error', { desde: vista.querySelector('[data-rec-origen]') })
        else
          avisar({
            titulo: `La comanda de ${laMesa(c.mesa)} no llegó a cocina`,
            detalle: sinRed ? 'Sin conexión. Se manda sola cuando vuelva la red.' : 'Cocina no contesta. Reintenta: no se duplica.',
            tono: 'mal',
            icono: Alert02Icon,
            accion: sinRed ? undefined : { texto: 'Reintentar', alHacer: () => reintentarEnvio(c.id) },
          })
      } else if (fase === 'listo' && meToca(c) && !enCocinaAhora) {
        momento('listaServir', vista ? { desde: vista.querySelector('[data-rec-final]') } : { x: 0.5, y: 0.1 })
        const p = personaActual()
        const bolsa = esDeLlevar(c.mesa)
        // En Para llevar no hace falta: la bolsa se cierra a la vista.
        if (!vista && !(bolsa && rutaActual() === 'para-llevar'))
          avisar({
            titulo: bolsa ? `${pedidoDe(c.mesa)?.nombre || nombreDeMesa(c.mesa)} · lista para llevar` : `${nombreDeMesa(c.mesa)} · lista para servir`,
            detalle: `${piezas(c)} en el pase`,
            icono: Dish01Icon,
            // Si su comanda está abierta aquí mismo (sólo quedó fuera de la vista), se va a ella; si no, a su mesa.
            accion: rondaEnSuLista(c.id) ? { texto: 'Ver', alHacer: () => void mostrarRonda(c.id) } : bolsa ? (p && puede(p.rol, 'para-llevar') ? { texto: 'Ver bolsa', alHacer: () => verBolsa(c.mesa) } : undefined) : p && puede(p.rol, 'mesas') ? { texto: 'Ver mesa', alHacer: () => verMesa(c.mesa) } : undefined,
            fuera: { url: bolsa ? hrefDe('para-llevar') : `${hrefDe('mesas')}?mesa=${c.mesa}`, etiqueta: `lista-${c.id}` },
          })
      }
    }
  })
}
