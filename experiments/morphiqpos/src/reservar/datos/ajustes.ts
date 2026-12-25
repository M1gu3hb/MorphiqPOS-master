import { esDia } from './fechas'
import { TOPES } from './topes'
import type { Ajustes, ComoSeElige, Cuando, FormaDeTrabajar, Monto, Pregunta, Regla, Tramo, Trato } from './tipos'

// LO QUE EL NEGOCIO ELIGE. Se empieza por una de cuatro formas de trabajar y de ahí se mueve lo que haga falta. Todo lo que se
// guarda vuelve a pasar por `leerAjustes`: lo que no se entienda se queda como venía de fábrica.

const NADA: Trato = { revisa: false, cobro: 'nada' }
/** Cien pesos por persona: lo que más se ve en México como anticipo chico. */
export const MONTO_DE_FABRICA: Monto = { por: 'persona', centavos: 10_000 }

export const FORMAS_DE_TRABAJAR: Readonly<Record<FormaDeTrabajar, Readonly<{ siempre: Trato; elige: ComoSeElige }>>> = {
  llegan: { siempre: NADA, elige: 'asignan' },
  confirmo: { siempre: { revisa: true, cobro: 'nada' }, elige: 'asignan' },
  anticipo: { siempre: { revisa: false, cobro: 'anticipo', monto: MONTO_DE_FABRICA }, elige: 'asignan' },
  eligen: { siempre: NADA, elige: 'mapa' },
}
const FORMAS = Object.keys(FORMAS_DE_TRABAJAR) as FormaDeTrabajar[]
/** Qué forma de trabajar es, o `null` si ya la acomodó a su modo. */
export const formaDe = (a: Ajustes): FormaDeTrabajar | null =>
  FORMAS.find((f) => {
    const x = FORMAS_DE_TRABAJAR[f]
    return x.elige === a.elige && x.siempre.revisa === a.siempre.revisa && x.siempre.cobro === a.siempre.cobro
  }) ?? null
/** Cambia la forma de trabajar y nada más: su horario, su cara y sus reglas siguen. */
export const conForma = (a: Ajustes, f: FormaDeTrabajar): Ajustes => ({ ...a, ...FORMAS_DE_TRABAJAR[f] })

export const semanaIgual = (t: Tramo): readonly (readonly Tramo[])[] => Array.from({ length: 7 }, () => [t])
export const PREGUNTAS: readonly Pregunta[] = ['ocasion', 'alergias', 'nota', 'correo']
export const LARGO_TEXTO = { titulo: 40, bienvenida: 140, gracias: 140 } as const

export const ajustesDeFabrica = (f: FormaDeTrabajar = 'llegan', horario: Tramo = { desde: 13 * 60, hasta: 23 * 60 }): Ajustes => ({
  ...FORMAS_DE_TRABAJAR[f],
  reglas: [],
  siFalto: { desde: 1, pide: 'anticipo', monto: MONTO_DE_FABRICA },
  mesasFuera: [],
  zonasFuera: [],
  enLinea: 38,
  maxPersonas: 8,
  semana: semanaIgual(horario),
  cerrados: [],
  cada: 30,
  dura: { chica: 90, grande: 120, grandeDesde: 5 },
  antes: { minimo: 60, maximoDias: 30 },
  tolerancia: 15,
  cancela: { cobra: false, horas: 4 },
  preguntas: ['ocasion', 'nota'],
  textos: { titulo: '', bienvenida: '', gracias: '' },
  cara: null,
  guardaDias: 90,
})

// ─── Leer lo guardado ───────────────────────────────────────────────────────

type Suelto = Record<string, unknown>
const objeto = (x: unknown): Suelto => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Suelto) : {})
const lista = (x: unknown): readonly unknown[] => (Array.isArray(x) ? x : [])
const entero = (x: unknown, min: number, max: number, si: number) => (typeof x === 'number' && Number.isInteger(x) ? Math.min(max, Math.max(min, x)) : si)
/** Al cuarto de hora: así ninguna mesa se comparte a medias. */
const alCuarto = (x: unknown, min: number, max: number, si: number) => Math.round(entero(x, min, max, si) / 15) * 15
const uno = <T>(x: unknown, de: readonly T[], si: T) => de.find((y) => y === x) ?? si
const ids = (x: unknown) => [...new Set(lista(x).filter((y): y is string => typeof y === 'string' && /^[\w.:-]{1,64}$/.test(y)))].slice(0, 400)
/** Sin caracteres que no se ven, en un renglón y hasta donde cabe. */
export const limpio = (x: unknown, largo: number) => (typeof x === 'string' ? x.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trimStart().slice(0, largo) : '')

const esMonto = (x: unknown): x is Monto => {
  const { por, centavos } = objeto(x)
  return (por === 'reserva' || por === 'persona') && typeof centavos === 'number' && Number.isInteger(centavos) && centavos > 0 && centavos <= TOPES.montoMaximo
}
function leerTrato(x: unknown): Trato | null {
  const { revisa, cobro, monto } = objeto(x)
  if (typeof revisa !== 'boolean') return null
  if (cobro === 'nada') return { revisa, cobro }
  return (cobro === 'anticipo' || cobro === 'garantia') && esMonto(monto) ? { revisa, cobro, monto: { por: monto.por, centavos: monto.centavos } } : null
}
function leerCuando(x: unknown): Cuando | null {
  const c = objeto(x)
  const n = (v: unknown, a: number, b: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b
  if (c.tipo === 'personas' && n(c.desde, 1, TOPES.personas)) return { tipo: 'personas', desde: c.desde }
  if (c.tipo === 'hora' && n(c.desde, 0, 2 * 1440)) return { tipo: 'hora', desde: c.desde }
  if (c.tipo === 'fecha' && esDia(c.dia)) return { tipo: 'fecha', dia: c.dia }
  const dias = c.tipo === 'dias' ? [...new Set(lista(c.dias).filter((d): d is number => n(d, 0, 6)))].sort((a, b) => a - b) : []
  return dias.length ? { tipo: 'dias', dias } : null
}
const leerReglas = (x: unknown): readonly Regla[] =>
  lista(x)
    .flatMap((y) => {
      const r = objeto(y)
      const [cuando, trato] = [leerCuando(r.cuando), leerTrato(r.trato)]
      return cuando && trato && typeof r.id === 'string' && /^[\w-]{1,40}$/.test(r.id) ? [{ id: r.id, cuando, trato }] : []
    })
    .slice(0, 12)

const esTramo = (x: unknown): x is Tramo => {
  const { desde, hasta } = objeto(x)
  return typeof desde === 'number' && typeof hasta === 'number' && Number.isInteger(desde) && Number.isInteger(hasta) && desde >= 0 && desde < 1440 && hasta > desde && hasta <= desde + 1440 && desde % 15 === 0 && hasta % 15 === 0
}
/** Siete días, cada uno con sus tramos en orden y sin encimarse. */
function leerSemana(x: unknown): readonly (readonly Tramo[])[] | null {
  const s = lista(x)
  if (s.length !== 7 || !s.every((d) => Array.isArray(d) && d.length <= 3 && d.every(esTramo))) return null
  const dias = (s as Tramo[][]).map((d) => d.map(({ desde, hasta }) => ({ desde, hasta })).sort((a, b) => a.desde - b.desde))
  return dias.every((d) => d.every((t, i) => !i || t.desde >= d[i - 1].hasta)) ? dias : null
}

export function leerAjustes(crudo: unknown, fabrica: Ajustes = ajustesDeFabrica(), leerCara: (x: unknown) => Ajustes['cara'] = () => null): Ajustes {
  const c = objeto(crudo)
  const [dura, antes, siFalto, textos] = [objeto(c.dura), objeto(c.antes), objeto(c.siFalto), objeto(c.textos)]
  const f = fabrica
  return {
    siempre: leerTrato(c.siempre) ?? f.siempre,
    reglas: leerReglas(c.reglas),
    siFalto: { desde: entero(siFalto.desde, 1, 9, f.siFalto.desde), pide: uno(siFalto.pide, ['nada', 'reviso', 'anticipo'] as const, f.siFalto.pide), monto: esMonto(siFalto.monto) ? siFalto.monto : f.siFalto.monto },
    elige: uno(c.elige, ['mapa', 'zona', 'asignan'] as const, f.elige),
    mesasFuera: ids(c.mesasFuera),
    zonasFuera: ids(c.zonasFuera),
    enLinea: entero(c.enLinea, 0, 2000, f.enLinea),
    maxPersonas: entero(c.maxPersonas, 1, TOPES.personas, f.maxPersonas),
    semana: leerSemana(c.semana) ?? f.semana,
    cerrados: [...new Set(lista(c.cerrados).filter(esDia))].sort().slice(0, 200),
    cada: uno(c.cada, [15, 30, 60] as const, f.cada),
    dura: { chica: alCuarto(dura.chica, 30, 480, f.dura.chica), grande: alCuarto(dura.grande, 30, 480, f.dura.grande), grandeDesde: entero(dura.grandeDesde, 2, TOPES.personas, f.dura.grandeDesde) },
    antes: { minimo: entero(antes.minimo, 0, 7 * 1440, f.antes.minimo), maximoDias: entero(antes.maximoDias, 1, 180, f.antes.maximoDias) },
    tolerancia: entero(c.tolerancia, 0, 120, f.tolerancia),
    cancela: { cobra: objeto(c.cancela).cobra === true, horas: entero(objeto(c.cancela).horas, 0, 168, f.cancela.horas) },
    preguntas: 'preguntas' in c ? PREGUNTAS.filter((p) => lista(c.preguntas).includes(p)) : f.preguntas,
    textos: { titulo: limpio(textos.titulo, LARGO_TEXTO.titulo), bienvenida: limpio(textos.bienvenida, LARGO_TEXTO.bienvenida), gracias: limpio(textos.gracias, LARGO_TEXTO.gracias) },
    cara: leerCara(c.cara),
    guardaDias: entero(c.guardaDias, 1, 365, f.guardaDias),
  }
}
