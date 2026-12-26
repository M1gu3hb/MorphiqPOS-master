import type { CuentaEnPantalla, PagoEnPantalla } from '@morphiqpos/contracts'
import { centavos as enteros, repartirPorPesos } from '@morphiqpos/domain/dinero'
import { consumoPorPersona, repartirElPago } from '@morphiqpos/domain/venta'

import { importeDe } from '~/data/menu'

import type { Ajuste, CobroDeMesa } from '../cobro'
import { cuentaDe, lineasDe, loPagadoEn, type CuentaViva, type Propina, type Sesion } from './estado'
import { enCentavos, enPesos } from './traducir'

// CUÁNTO SE COBRA AHORA, CON EL MOTOR. Contesta lo mismo que `cobroDe` (site/cobro.ts), de la cuenta que dijo el servidor: su total, sus
// partes y lo que ya se pagó. Todo va en centavos enteros y se reparte con las mismas funciones que usa él (packages/domain), así
// que lo que se ve aquí es lo que va a cobrar. Si no fuera, no cobra: compara el total que la pantalla dijo.
//
// · Sin nadie que haya pagado, la división es la que se elija aquí, o la que el servidor ya tenga. Se guarda allá al cobrar la primera.
// · Con alguien pagado mandan las partes del servidor, y cuánto dejó de propina dice con cuál se empezó.
// · Si la cuenta cambió después, el servidor suelta las partes: lo que falta es una sola, y se puede volver a dividir parejo.

const suma = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const repartir = (monto: number, pesos: readonly number[]) => repartirPorPesos(enteros(BigInt(monto)), pesos.some((p) => p > 0) ? pesos : pesos.map(() => 1)).map(Number)
/** Lo que paga cada quien, según lo que pesa. */
const partir = (falta: number, pesos: readonly bigint[]) => (pesos.length === 1 ? [falta] : repartirElPago(BigInt(falta), 0n, pesos).map((p) => Number(p.consumoCentavos)))
const parejo = (n: number) => Array.from({ length: n }, () => 0n)

/** Una parte de la cuenta. `indice`: cómo la llama el servidor; sin él, es la cuenta entera (o lo que falta de ella). */
type Parte = Readonly<{ indice?: number; total: number; pagado: number; dejo: number; lista: boolean }>
/** Lo que hay que decirle al servidor para dividirla así, desde 1. */
export type Division = Readonly<{ personas: number; reparto: readonly Readonly<{ lineaId: string; persona: number; piezas: number }>[] }>

const propinaEn = (p: Propina, cuenta: number) => (p.modo === 'pct' ? Math.round((cuenta * p.valor) / 100) : enCentavos(p.valor))

/** Qué piezas de cada línea dijo cada quien que son suyas, y las que no son de nadie, al final. */
function piezasDe({ reparto }: Pick<Ajuste, 'reparto'>, id: string, cantidad: number, personas: number) {
  const piezas = Array.from({ length: personas + 1 }, () => 0)
  for (let k = 0; k < cantidad; k++) {
    const de = reparto[`${id}#${k}`]
    piezas[de !== undefined && de < personas ? de : personas]++
  }
  return piezas
}
/**
 * Lo que pesa cada quien: lo suyo y su parte de lo que es de todos (packages/app → venta/dividir.ts, `pesosDe`). Parejo, todo es de
 * todos; y no es lo mismo que partir el total: con el IVA aparte, el centavo que sobra cae en otro lado.
 */
function pesosDe(s: Sesion, n: number, viva: CuentaViva, elegido: Ajuste, personas: number): readonly bigint[] {
  const ajuste = elegido.modo === 'platillos' ? elegido : { reparto: {} }
  const suyo = parejo(personas) as bigint[]
  let deTodos = 0n
  for (const l of lineasDe(s, n)) {
    const alla = viva.alDia ? viva.de.renglones.find((r) => r.id === viva.ids[l.id])?.importeCentavos : undefined
    const trozos = repartirPorPesos(enteros(BigInt(alla ?? enCentavos(importeDe(l)))), piezasDe(ajuste, l.id, l.cantidad, personas))
    for (const i of suyo.keys()) suyo[i] += trozos[i]
    deTodos += trozos[personas]
  }
  return consumoPorPersona(suyo, deTodos)
}
const repartoDe = (s: Sesion, n: number, { ids }: CuentaViva, ajuste: Ajuste, personas: number): Division['reparto'] =>
  ajuste.modo !== 'platillos'
    ? []
    : lineasDe(s, n).flatMap((l) => {
        const lineaId = ids[l.id]
        return lineaId ? piezasDe(ajuste, l.id, l.cantidad, personas).slice(0, personas).flatMap((piezas, i) => (piezas ? [{ lineaId, persona: i + 1, piezas }] : [])) : []
      })

/** Los pagos de cada parte, en el orden en que se cobraron. */
function porParte(pagos: readonly PagoEnPantalla[]): readonly (readonly [number | null, readonly PagoEnPantalla[]])[] {
  const son = new Map<number | null, PagoEnPantalla[]>()
  for (const p of pagos) son.set(p.parte, [...(son.get(p.parte) ?? []), p])
  return [...son]
}
const dado = (pagos: readonly PagoEnPantalla[]) => ({ pagado: suma(pagos.map((p) => p.montoCentavos)), dejo: suma(pagos.map((p) => p.propinaCentavos)) })

/** Con alguien ya cobrado: las que pagaron, delante, y las que faltan. `dividir`: lo que falta se parte otra vez. */
function partesConPagos(s: Sesion, n: number, viva: CuentaViva, falta: number, elegido: Ajuste): Readonly<{ partes: readonly Parte[]; dividir: Division | null; suelta: boolean }> {
  const { de } = viva
  const pagos = loPagadoEn(viva)
  const grupos = porParte(pagos)
  const quedan = new Set(de.partes.map((p) => p.indice))
  const idas = grupos.filter(([k]) => k === null || !quedan.has(k)).map(([, suyos]): Parte => ({ total: dado(suyos).pagado, ...dado(suyos), lista: true }))
  const suyas = de.partes.map((p): Parte => ({ indice: p.indice, total: p.totalCentavos, ...dado(pagos.filter((x) => x.parte === p.indice)), lista: p.pagada }))
  if (suyas.some((p) => !p.lista)) return { partes: [...idas, ...suyas], dividir: null, suelta: false }
  if (falta <= 0) return { partes: [...idas, ...suyas], dividir: null, suelta: true }
  // Ya no hay partes por pagar y todavía falta: es una más, o las que se digan.
  const listas = [...idas, ...suyas]
  const personas = elegido.tocoPartes ? Math.max(1, elegido.partes - listas.length) : 1
  const ultimo = Math.max(0, ...pagos.map((p) => p.parte ?? 0))
  const nuevas = partir(falta, pesosDe(s, n, viva, { ...elegido, modo: 'iguales' }, personas)).map((total, i): Parte => ({ ...(personas > 1 && { indice: ultimo + 1 + i }), total, pagado: 0, dejo: 0, lista: false }))
  return { partes: [...listas, ...nuevas], dividir: personas > 1 ? { personas, reparto: [] } : null, suelta: true }
}
/** Nadie ha pagado: la división que se eligió aquí, o la que ya tenga el servidor. */
function partesSinPagos(s: Sesion, n: number, viva: CuentaViva, falta: number, elegido: Ajuste) {
  const { de } = viva
  const suyas = de.partes.map((p): Parte => ({ indice: p.indice, total: p.totalCentavos, pagado: 0, dejo: 0, lista: false }))
  const sirven = suyas.length > 0 && viva.alDia && suma(suyas.map((p) => p.total)) === falta
  if (sirven && !elegido.tocoPartes) return { partes: suyas, dividir: null, suya: true }
  const personas = elegido.partes
  const totales = partir(falta, pesosDe(s, n, viva, elegido, personas))
  const partes = totales.map((total, i): Parte => ({ ...(personas > 1 && { indice: i + 1 }), total, pagado: 0, dejo: 0, lista: false }))
  const yaEsta = personas === 1 ? !de.partes.length : sirven && suyas.length === personas && suyas.every((p, i) => p.total === totales[i] && p.indice === i + 1)
  return { partes, dividir: yaEsta ? null : { personas, reparto: repartoDe(s, n, viva, elegido, personas) }, suya: false }
}

/**
 * La propina de cada parte. Lo que dejaron las que ya pagaron dice cuál se eligió al empezar: si es la que está puesta aquí, ésa; si no,
 * el por ciento que da justo eso, o el monto.
 */
function propinasDe(partes: readonly Parte[], cuenta: number, puesta: Propina): Readonly<{ propina: Propina; monto: number; cadaUna: readonly number[] }> {
  const pesos = partes.map((p) => p.total)
  const con = (propina: Propina) => {
    const monto = propinaEn(propina, cuenta)
    return { propina, monto, cadaUna: repartir(monto, pesos) }
  }
  const listas = partes.flatMap((p, i) => (p.lista ? [i] : []))
  const cuadra = (x: ReturnType<typeof con>) => listas.every((i) => x.cadaUna[i] === partes[i].dejo)
  const aqui = con(puesta)
  if (cuadra(aqui)) return aqui
  for (let valor = 0; valor <= 100; valor++) {
    const una = con({ modo: 'pct', valor })
    if (cuadra(una)) return una
  }
  const [pagado, dejaron] = [suma(listas.map((i) => partes[i].total)), suma(listas.map((i) => partes[i].dejo))]
  const deben = partes.map((p) => (p.lista ? 0 : p.total))
  const resto = pagado > 0 ? Math.round((dejaron * suma(deben)) / pagado) : 0
  const suyas = resto > 0 ? repartir(resto, deben) : deben.map(() => 0)
  return { propina: { modo: 'monto', valor: enPesos(dejaron + resto) }, monto: dejaron + resto, cadaUna: partes.map((p, i) => (p.lista ? p.dejo : suyas[i])) }
}

/** Lo que sólo se sabe con el motor, para mandar el cobro (datos/cobrar-vivo.ts). */
export type EnElMotor = Readonly<{
  cuentaId: string
  /** Cuál parte se paga. Sin él, la cuenta entera. */
  indice?: number
  /** Antes de cobrar hay que dividirla así. Nulo: ya está como se ve. */
  dividir: Division | null
  /** Las partes a las que no les toca nada: se cierran antes de la última, o la cuenta se quedaría abierta. */
  enCero: readonly number[]
  /** Ya pagaron algo y lo que falta no está dividido: se puede repartir otra vez. */
  suelta: boolean
  /** Lo que falta de esta parte y su propina, en centavos. */
  faltaCentavos: number
  propinaCentavos: number
}>

export function cobroVivo(s: Sesion, n: number, viva: CuentaViva, elegido: Ajuste): CobroDeMesa {
  const { de } = viva
  const cuenta = enCentavos(cuentaDe(s, n))
  const pagado = suma(loPagadoEn(viva).map((p) => p.montoCentavos))
  const [habia, usado] = [de.anticipo?.centavos ?? 0, Math.min(de.anticipo?.centavos ?? 0, Math.max(0, cuenta - pagado))]
  const falta = Math.max(0, cuenta - pagado - usado)
  const hay = loPagadoEn(viva).length > 0
  const { partes, dividir, suelta, suya } = hay ? { ...partesConPagos(s, n, viva, falta, elegido), suya: true } : { ...partesSinPagos(s, n, viva, falta, elegido), suelta: false }
  const { propina, monto, cadaUna } = propinasDe(partes, cuenta, elegido.propina)
  const deLaParte = partes.map((p, i) => (p.lista ? { consumo: 0, propina: 0 } : { consumo: Math.max(0, p.total - p.pagado), propina: Math.max(0, cadaUna[i] - p.dejo) }))
  const toca = deLaParte.map((x) => x.consumo + x.propina)
  const montos = partes.map((p, i) => enPesos(p.lista ? p.pagado + p.dejo : p.pagado + p.dejo + toca[i]))
  const deben = toca.flatMap((x, i) => (x > 0 ? [i] : []))
  const sigue = deben[0] ?? partes.length - 1
  const aPagar = deben.length ? toca[sigue] : 0
  // Si a nadie le toca pagar, la cuenta se cierra con la última que siga abierta.
  const cual = deben.length ? sigue : partes.reduce((u, p, i) => (p.lista ? u : i), sigue)
  // Parejo, entre una y otra hay a lo más dos centavos: el que sobra del consumo y el que sobra del IVA.
  const iguales = partes.every((p) => partes.every((q) => Math.abs(p.total - q.total) <= 2))
  const modo = suya && !suelta ? (iguales ? 'iguales' : 'platillos') : elegido.modo
  return {
    ajuste: { ...elegido, propina, partes: partes.length, modo },
    cuenta: enPesos(cuenta),
    montoPropina: enPesos(monto),
    total: enPesos(cuenta + monto),
    montos,
    recalculada: hay && partes.some((p) => p.lista && p.indice === undefined),
    pagadas: partes.length - deben.length,
    pagaron: partes.flatMap((p, i) => (p.lista ? [i] : [])),
    falta: enPesos(suma(toca)),
    anticipo: enPesos(usado),
    sobra: enPesos(habia - usado),
    deMas: enPesos(Math.max(0, pagado - cuenta)),
    sigue,
    aPagar: enPesos(aPagar),
    suConsumo: enPesos(deben.length ? deLaParte[sigue].consumo : 0),
    ultima: deben.length <= 1,
    folio: hay ? de.folio : undefined,
    motor: {
      cuentaId: de.id,
      indice: partes[cual].indice,
      dividir,
      enCero: partes.flatMap((p, i) => (!p.lista && toca[i] === 0 && p.indice !== undefined ? [p.indice] : [])),
      suelta: hay && suelta,
      faltaCentavos: deben.length ? deLaParte[sigue].consumo : 0,
      propinaCentavos: deben.length ? deLaParte[sigue].propina : 0,
    },
  }
}
