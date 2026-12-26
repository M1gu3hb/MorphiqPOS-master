import type { Rol as Puesto } from '@morphiqpos/contracts'

import { COLOR_DE_PUESTO } from './colores-de-puesto'
import { mxn, mxn0 } from './restaurante'

// LOS PUESTOS DEL EQUIPO (P10): cómo se llaman, de qué color es su gafete, qué pantallas abren y qué hacen sin pedir PIN.
// Son del servidor; aquí sólo se dicen. Qué hace cada uno sale de Ventas y cobro (P03) y de Cajas (P05), no se escribe dos veces.

/** Los que se dan aquí. Almacén espera a tener su pantalla: entrar para no ver nada sería peor. */
export type PuestoDado = Exclude<Puesto, 'almacen'>
/** Las pantallas que se encienden en la credencial, en este orden. */
export const PANTALLAS = ['mesas', 'orden', 'cobrar', 'cocina', 'corte', 'dia', 'negocio', 'configuracion'] as const
export type PantallaDada = (typeof PANTALLAS)[number]
export const SE_LLAMA: Readonly<Record<PantallaDada, string>> = {
  mesas: 'Mesas',
  orden: 'Orden',
  cobrar: 'Cobrar',
  cocina: 'Cocina',
  corte: 'Corte',
  dia: 'El día',
  negocio: 'Negocio',
  configuracion: 'Configuración',
}

type Dado = Readonly<{
  /** En la respuesta grande, sin suponer si es él o ella: «Itzel está en Mesas». */
  lugar: string
  color: string
  /** Lo escrito sobre su color. */
  tinta: string
  abre: readonly PantallaDada[]
  /** Autoriza a los demás. Darlo, quitarlo o cambiarle el PIN pide el PIN de quien lo hace. */
  manda?: true
}>
export const DADOS: Readonly<Record<Puesto, Dado>> = {
  mesero: { lugar: 'Mesas', color: COLOR_DE_PUESTO.mesero, tinta: '#2c1c02', abre: ['mesas', 'orden', 'cobrar'] },
  cajero: { lugar: 'Caja', color: COLOR_DE_PUESTO.cajero, tinta: '#ffffff', abre: ['mesas', 'orden', 'cobrar', 'corte'] },
  cocina: { lugar: 'Cocina', color: COLOR_DE_PUESTO.cocina, tinta: '#ffffff', abre: ['cocina'] },
  gerente: { lugar: 'Gerencia', color: COLOR_DE_PUESTO.gerente, tinta: '#ffffff', abre: ['mesas', 'orden', 'cobrar', 'cocina', 'corte', 'dia'], manda: true },
  administrador: { lugar: 'Administración', color: COLOR_DE_PUESTO.administrador, tinta: '#ffffff', abre: PANTALLAS, manda: true },
  dueno: { lugar: 'Todo', color: COLOR_DE_PUESTO.dueno, tinta: '#f3c76a', abre: PANTALLAS, manda: true },
  // No se da aquí, pero quien ya lo tiene está en el equipo y se le puede dar otro.
  almacen: { lugar: 'Almacén', color: COLOR_DE_PUESTO.almacen, tinta: '#ffffff', abre: [] },
}
export const seDa = (p: Puesto): p is PuestoDado => p !== 'almacen'
export const PUESTOS_DADOS: readonly PuestoDado[] = (Object.keys(DADOS) as Puesto[]).filter(seDa)
/** En el menú: el de la dueña dice además de quién es. */
export const enElMenu = (p: Puesto) => (p === 'dueno' ? 'Todo, como tú' : DADOS[p].lugar)

/** «Itzel está en» Mesas; quien es dueño «puede» Todo. */
export const antesDe = (corto: string, p: Puesto) => `${corto} ${p === 'dueno' ? 'puede' : 'está en'}`

/** Lo que se lee de Ventas y de Cajas. */
export type DeDonde = Readonly<{
  cobraElPiso: boolean
  descuentos: { activos: boolean; mesero: number; cajero: number }
  retiroCentavos: number
  cancela: 'pin' | 'gerencia'
}>
/** Una cosa que hace: hasta dónde llega sola y el ajuste que lo decide. */
export type Hace = Readonly<{ id: string; que: string; cuanto: string; lugar: 'descuento' | 'cobran' | 'retiros' | 'cancela' }>

/** Las pantallas que de verdad abre: el mesero no llega a Cobrar si sólo cobra la caja. */
export const abreCon = (p: Puesto, { cobraElPiso }: Pick<DeDonde, 'cobraElPiso'>): readonly PantallaDada[] => (p === 'mesero' && !cobraElPiso ? DADOS.mesero.abre.filter((x) => x !== 'cobrar') : DADOS[p].abre)

/** Hasta dónde llega sin que le pidan un PIN. Cocina no toca dinero y quien manda da el PIN: no llevan. */
export function haceSolo(p: Puesto, de: DeDonde): readonly Hace[] {
  if (p !== 'mesero' && p !== 'cajero') return []
  const tope = de.descuentos[p] / 100
  const descuenta: Hace = { id: 'descuento', que: 'Descuenta', cuanto: !de.descuentos.activos ? 'no' : tope ? `hasta ${tope} %` : 'con PIN', lugar: 'descuento' }
  const cancela: Hace = { id: 'cancela', que: 'Cancela lo enviado', cuanto: de.cancela === 'pin' ? 'con PIN' : 'no', lugar: 'cancela' }
  if (p === 'mesero') return [{ id: 'cobran', que: 'Cobra', cuanto: de.cobraElPiso ? 'sí' : 'no', lugar: 'cobran' }, descuenta, cancela]
  return [descuenta, { id: 'retiros', que: 'Saca efectivo', cuanto: de.retiroCentavos ? `hasta ${(de.retiroCentavos % 100 ? mxn : mxn0)(de.retiroCentavos / 100)}` : 'con PIN', lugar: 'retiros' }, cancela]
}

/** Quién puede dar qué puesto: la dueña, todos; administración, de gerencia para abajo; los demás, ninguno. */
export function puedeDar(yo: PuestoDado): readonly PuestoDado[] {
  if (yo === 'dueno') return PUESTOS_DADOS
  if (yo === 'administrador') return PUESTOS_DADOS.filter((p) => p !== 'administrador' && p !== 'dueno')
  return []
}

const DIA = 86_400_000
/** Con esto sin entrar, se dice: quizá ya no viene y todavía puede. */
export const YA_NO_VIENE = 30 * DIA
const MES = new Intl.DateTimeFormat('es-MX', { month: 'long' })
/** Lo que llama la atención de alguien. Si todo va bien, nada. */
export function aviso({ conPin, ultima }: Readonly<{ conPin: boolean; ultima: number | null }>, ahora: number): string | null {
  if (!conPin) return 'Sin PIN'
  if (ultima === null) return 'Aún no entra'
  return ahora - ultima >= YA_NO_VIENE ? `No entra desde ${MES.format(ultima)}` : null
}
