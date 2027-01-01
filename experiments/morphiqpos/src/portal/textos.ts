import type { Dice, Foto, No } from './datos/tipos'

// Lo que el portal dice cuando pasa algo. En un solo lugar, para leerlo de corrido y que suene a la misma persona.

/** Quién los atiende, para empezar una frase. */
export const elMesero = (mesero: string) => mesero || 'Tu mesero'
export const platillos = (n: number) => (n === 1 ? '1 platillo' : `${n} platillos`)
/** «la mesa 12», o como le digan: «Terraza norte». */
const laMesa = (nombre: string) => (/^Mesa \d+$/.test(nombre) ? `la ${nombre.toLowerCase()}` : nombre)
/** «Flan, Mezcal y Aguachile». */
const enFila = (t: readonly string[], y = 'y') => (t.length < 2 ? (t[0] ?? '') : `${t.slice(0, -1).join(', ')} ${y} ${t.at(-1)}`)
/** Nadie ha recibido lo que salió de aquí. */
export const SENA = 'Todavía no le llega a tu mesero. Hazle una seña.'

export const NO: Record<No, string> = {
  datos: 'Eso no se entendió. Revísalo e intenta otra vez.',
  'no-existe': 'Eso ya no está en la carta.',
  agotado: 'Se acabó por hoy.',
  cambio: 'Eso cambió en la carta. Elígelo otra vez.',
  lleno: 'Ya no cabe más en este pedido. Pídanlo y sigan con otro.',
  'mesa-llena': 'Ya hay muchos teléfonos en esta mesa. Pide desde el de alguien más.',
  'no-es-tuyo': 'Eso lo pidió alguien más. Sólo esa persona lo quita.',
  'ya-salio': 'Eso ya salió. Dile a tu mesero.',
  vacio: 'Todavía no hay nada que pedir.',
  pagada: 'Esta mesa ya pagó. Dile a tu mesero que la abra.',
  'no-se-puede': 'Desde el teléfono no se puede. Dile a tu mesero.',
  'sin-red': 'Sin internet no podemos avisar. Hazle una seña a tu mesero.',
  fallo: 'No alcanzó a salir. Intenta otra vez.',
  subio: 'Algo cambió de precio y no salió nada. Revísalo y pídelo otra vez.',
  'sin-confirmar': 'Falta que tu mesero confirme lo que pidieron. En cuanto lo haga, pide la cuenta.',
  'clave-usada': 'No alcanzó a salir. Intenta otra vez.',
}

/** En qué va el pedido: título y detalle. */
export function enQueVa(f: Pick<Foto, 'fase' | 'porSalir' | 'mesa' | 'recibido' | 'tarda'>, n: number, listos: number, fallo: boolean): readonly [string, string] {
  if (fallo) return ['No alcanzó a salir', 'Lo que juntaron sigue aquí.']
  if (f.porSalir) return ['Su pedido está guardado', 'Sale solo en cuanto vuelva el internet.']
  switch (f.fase) {
    case 'recibido':
      return ['La cocina ya lo tiene', 'Empieza en cuanto haya lugar en la brasa.']
    case 'encurso':
      return ['En preparación', `${listos} de ${n} listos`]
    case 'listo':
      return ['Ya va para su mesa', 'Buen provecho.']
    default:
      if (!f.recibido) return f.tarda ? ['Todavía no le llega a tu mesero', 'Hazle una seña. Su pedido sigue guardado aquí.'] : ['Avisando a tu mesero', 'En cuanto lo tenga, se los decimos aquí.']
      return f.mesa.abierta ? [`${elMesero(f.mesa.mesero)} ya tiene su pedido`, 'Lo confirma con ustedes y sale a la cocina.'] : [`${elMesero(f.mesa.mesero)} ya sabe que están aquí`, 'Les abre la mesa y confirma su pedido con ustedes.']
  }
}

/** La carta sin pedir, con la mesa ya pagada. */
export const SOLO_VER = 'Sólo puedes ver la carta. Para pedir, dile a tu mesero que abra la mesa y lee otra vez el código.'
export const GUIA = 'Toca un platillo para verlo, o + para sumarlo a la mesa.'

function loQueDice(d: Dice, f: Foto): string {
  const nombres = (y?: string) => enFila((d.platillos ?? []).map((id) => f.carta.find((p) => p.id === id)?.nombre ?? 'eso'), y)
  switch (d.que) {
    // No se dice quién: pudo ser el mesero, la caja al cobrar o la gerencia.
    case 'vacio':
      return 'Quitaron su pedido de la cuenta. Pueden empezar otro.'
    case 'cambio':
      return 'Cambiaron su pedido. Vean cómo quedó.'
    case 'sin-confirmar':
      return 'Nadie alcanzó a confirmar su pedido y se borró. Pídanlo otra vez.'
    case 'mudada':
      return `Ahora están en ${laMesa(f.mesa.nombre)}.`
    case 'juntas':
      return `Juntaron las mesas: la cuenta es una sola, en ${laMesa(f.mesa.nombre)}.`
    case 'acabo':
      return `Ya no hay ${nombres('ni')}. Lo demás sí va.`
    case 'precio':
      return `Cambió el precio de ${nombres()}. Vean su cuenta.`
    case 'cobrada':
      return `La cuenta ya se cobró y esto no alcanzó a entrar: ${nombres()}. No se lo cobraron ni va en camino. Llama a tu mesero.`
  }
}

/** Lo que cambió del lado del restaurante: se dice en cualquier vista. */
export const loQueCambio = (f: Foto): string | null => (f.dice ? loQueDice(f.dice, f) : null)

/** Lo que se queda dicho encima de la barra mientras dure. */
export function loQuePasa(f: Foto): string | null {
  if (f.sinRed) return 'Sin internet. Lo que sumes se guarda y sale solo.'
  if (f.tarda) return SENA
  if (f.dice) return loQueCambio(f)
  if (!f.puede.pide || f.mesa.abierta || f.rondas.length) return null
  return `Vayan eligiendo. ${f.puede.confirma === 'mesa' ? 'Lo que pidan sale directo a la cocina.' : 'Sale en cuanto les abran la mesa.'}`
}

export const PARADAS = {
  apagado: ['Pide la carta a tu mesero', 'Aquí la carta es de papel por ahora.'],
  'codigo-viejo': ['Este código ya se cambió', 'Pide el de tu mesa.'],
  pagada: ['Esta mesa ya pagó', 'Si apenas te sentaste, dile a tu mesero que la abra y lee otra vez el código.'],
  cerrada: ['Esta cuenta ya se cerró', 'Lee otra vez el código de tu mesa.'],
  llena: ['Ya hay muchos teléfonos en esta mesa', 'Pide desde el de alguien más.'],
} as const
