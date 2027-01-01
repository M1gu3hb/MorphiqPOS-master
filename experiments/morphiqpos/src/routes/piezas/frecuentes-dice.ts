import { enDinero } from '~/data/restaurante'
import type { Armar, Todo } from '~/fidelidad/armar'
import { AL_SELLAR, DISENOS, estiloDe, MATERIALES, SELLOS, type Guardado } from '~/fidelidad/cara/estilos'
import { LETRAS } from '~/fidelidad/cara/letras'
import { premiosDe } from '~/fidelidad/datos/programa'
import type { Programa } from '~/fidelidad/datos/tipos'
import type { Hex } from '~/portal/colores'
import type { Nombre } from '~/ui/senal-dice'

import { elQueCambio } from './portal-dice'

// CÓMO SE LLAMA CADA CAMBIO DE «CLIENTE FRECUENTE» cuando se guarda, dicho con lo que quedó puesto: «Tarjeta de 8 visitas, guardada».

export const PAREJAS: readonly { color: Hex; sello2: Hex; nombre: string }[] = [
  { color: '#2a1230', sello2: '#ff8a4c', nombre: 'Obispo y naranja' },
  { color: '#f5ecdb', sello2: '#a3261c', nombre: 'Crema y vino' },
  { color: '#12352b', sello2: '#e8c27a', nombre: 'Botella y latón' },
  { color: '#ffc53d', sello2: '#c2261c', nombre: 'Mostaza y rojo' },
  { color: '#1d3f8f', sello2: '#ffd9c2', nombre: 'Añil y durazno' },
]
export const parejaDe = (color: Hex, sello2: Hex) => PAREJAS.find((p) => p.color === color && p.sello2 === sello2)
export const CANJEA = { piso: 'Quien atiende', caja: 'Sólo la caja', gerencia: 'Con PIN de gerencia' } as const

const pesos = (centavos: number) => enDinero(centavos / 100)
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

function diceCara(que: string, antes: Guardado, nuevo: Guardado): Nombre {
  const [de, e] = [estiloDe(antes), estiloDe(nuevo)]
  switch (que) {
    case 'diseno':
      return { que: `Diseño «${DISENOS[nuevo.diseno].nombre}»` }
    case 'material': {
      const { nombre, acabados } = MATERIALES[e.material]
      return { que: `${nombre} ${acabados.find((a) => a.id === e.acabado)!.nombre.toLowerCase()}`, dice: e.material === 'foto' ? 'guardada' : 'guardado' }
    }
    case 'color': {
      const suya = parejaDe(e.color, e.sello2)
      return { que: suya ? `Colores ${suya.nombre.toLowerCase()}` : 'Tus colores', dice: 'guardados' }
    }
    case 'sello':
      if (de.sello !== e.sello) return { que: `Sello de ${SELLOS[e.sello].toLowerCase()}` }
      if (de.alSellar !== e.alSellar) return { que: `Al sellar ${AL_SELLAR[e.alSellar].toLowerCase()}` }
      return { que: 'Cómo se ve lo que se junta' }
    case 'letra':
      return { que: `Letra ${LETRAS[e.letra].nombre.toLowerCase()}`, dice: 'guardada' }
    case 'frase':
      return e.frase.trim() ? { que: 'Frase', dice: 'guardada' } : { que: 'Sin frase' }
    case 'logo':
      return { que: e.logo ? 'Con tu logo' : 'Sin logo' }
    case 'foto':
      return de.revela === e.revela ? { que: 'Foto', dice: 'guardada' } : { que: e.revela ? 'La foto se va pintando' : 'La foto sale con todo su color' }
    default:
      return { que: 'El cambio' }
  }
}

function diceReglas(que: string, antes: Programa, p: Programa, secciones: Armar['secciones']): Nombre {
  switch (que) {
    case 'como':
      return { que: p.como === 'visitas' ? 'Se junta por visitas' : 'Se junta por puntos' }
    case 'cuantas':
      return { que: `Tarjeta de ${cuantos(p.visitas.cuantas, 'visita', 'visitas')}`, dice: 'guardada' }
    case 'minimo':
      return { que: p.visitas.minimo ? `Consumo mínimo de ${pesos(p.visitas.minimo)}` : 'Sin consumo mínimo' }
    case 'porCada':
      return { que: `Cada ${pesos(p.puntos.porCada)} da ${cuantos(p.puntos.da, 'punto', 'puntos')}` }
    case 'premios': {
      const [de, son] = [premiosDe(antes), premiosDe(p)]
      if (son.length < de.length) return { listo: 'Se quitó el premio' }
      if (son.length > de.length) return { que: 'Premio nuevo' }
      const cual = son.find((x) => JSON.stringify(x) !== JSON.stringify(de.find((y) => y.id === x.id)))
      return { que: cual ? `Premio «${cual.nombre}»` : 'Premios', ...(!cual && { dice: 'guardados' as const }) }
    }
    case 'cuenta': {
      const cual = elQueCambio(antes.fuera, p.fuera)
      const [nombre, si] = cual
        ? [secciones.find((s) => s.id === cual)?.nombre ?? 'Esa sección', !p.fuera.includes(cual)]
        : antes.paraLlevar !== p.paraLlevar
          ? ['Para llevar', p.paraLlevar]
          : ['Cuentas con descuento', p.conDescuento]
      return { que: `${nombre}: ${si ? 'sí' : 'no'} suma` }
    }
    case 'enCobrar':
      return { que: p.enCobrar ? 'Se ofrece al cobrar' : 'No se ofrece al cobrar' }
    case 'mas':
      if (antes.caduca !== p.caduca) return { que: p.caduca === null ? 'Lo juntado no se vence' : `Se vence a los ${p.caduca} meses sin venir` }
      if (antes.canjea !== p.canjea) return { que: `Entrega premios: ${CANJEA[p.canjea].toLowerCase().replace('pin', 'PIN')}` }
      if (antes.topes.porDia !== p.topes.porDia) return { que: cuantos(p.topes.porDia, 'cuenta por día', 'cuentas por día'), dice: p.topes.porDia === 1 ? 'guardada' : 'guardadas' }
      return { que: 'Lo que se guardan sus datos' }
    default:
      return { que: 'El cambio' }
  }
}

export function diceTarjeta(que: string, antes: Todo, { programa, cara }: Todo, secciones: Armar['secciones']): Nombre {
  if (que === 'encendida') return { listo: programa.encendido ? 'Tarjeta encendida' : 'Tarjeta apagada' }
  if (que === 'vuelta') return { listo: 'Quedó como venía' }
  return antes.cara === cara ? diceReglas(que, antes.programa, programa, secciones) : diceCara(que, antes.cara, cara)
}
