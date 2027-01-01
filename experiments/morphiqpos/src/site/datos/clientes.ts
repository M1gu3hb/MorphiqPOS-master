import { useMemo } from 'react'

import { buscarClientes, type Cliente } from '~/data/clientes'

import * as motor from './clientes-vivos'
import type { No } from './contesta'
import { useSesion, type Sesion } from './estado'

// LOS CLIENTES, CON DOS SALIDAS: en la demostración viven en la sesión (datos/memoria.ts); con el motor son del servidor
// (datos/clientes-vivos.ts). Los dos tienen los mismos nombres, y la pantalla no sabe cuál es.

export type ListaDeClientes = Readonly<{
  clientes: readonly Cliente[]
  /** Lo de todos, se busque lo que se busque. Sin él: a quien mira no le toca. */
  suman?: Readonly<{ clientes: number; visitas: number; gasto: number; mejores: readonly Cliente[] }>
  /** Todavía no contesta nadie: no es que no haya. */
  trayendo: boolean
  /** Por qué no llegaron. */
  porque?: string
  /** Escribió parte de un teléfono y sólo puede buscar con los diez números o con los últimos cuatro. */
  faltanCifras: boolean
  /** Hay más: trae los que siguen. */
  mas?: () => Promise<void>
}>
/** Lo que sólo sabe el servidor de cada quien. */
export type FichaEnPantalla = Cliente &
  Readonly<{
    pide: readonly Readonly<{ nombre: string; piezas: number }>[]
    ultimasVisitas: readonly Readonly<{ id: string; cuando: number; folio: string; gasto: number; dice: string }>[]
    mismoTelefono: readonly Readonly<{ id: string; nombre: string; visitas: number }>[]
  }>
export type DatosDeCliente = Readonly<{ nombre: string; telefono: string; nota?: string }>
/** `yaEs`: ese teléfono ya es de este otro. */
export type SalioCliente = Readonly<{ ok: true; id: string }> | (No & Readonly<{ yaEs?: Cliente }>)

/** Los que más han dejado, los primeros. */
const MEJORES = 4
function useDeMuestra(texto: string): ListaDeClientes {
  const { clientes, clienteDe } = useSesion()
  return useMemo(() => {
    const mesas = new Map(Object.entries(clienteDe).map(([n, id]) => [id, Number(n)]))
    const conMesa = clientes.map((c) => (mesas.has(c.id) ? { ...c, mesa: mesas.get(c.id) } : c))
    return {
      clientes: buscarClientes(conMesa, texto),
      suman: {
        clientes: clientes.length,
        visitas: clientes.reduce((t, c) => t + c.visitas, 0),
        gasto: clientes.reduce((t, c) => t + c.gasto, 0),
        mejores: [...clientes].sort((a, b) => b.gasto - a.gasto).slice(0, MEJORES),
      },
      trayendo: false,
      faltanCifras: false,
    }
  }, [clientes, clienteDe, texto])
}
const deLaMesa = (s: Pick<Sesion, 'clientes' | 'clienteDe'>, n: number) => s.clientes.find((c) => c.id === s.clienteDe[n]) ?? null

type Puerto = Readonly<{
  useClientes: (texto: string, abierta?: boolean) => ListaDeClientes
  useFicha: (id: string | undefined) => FichaEnPantalla | Cliente | undefined
  /** El de la cuenta de esa mesa, si tiene. `s`: la de cuando se tocó «Cobrar»; al terminar, la mesa ya quedó libre y en la de ahora no hay nadie. */
  useClienteDeMesa: (n: number, s?: Sesion) => Cliente | null
}>
const ejemplo: Puerto = {
  useClientes: useDeMuestra,
  useFicha: (id) => useSesion().clientes.find((c) => c.id === id),
  useClienteDeMesa: (n, s) => {
    const deAhora = useSesion()
    return deLaMesa(s ?? deAhora, n)
  },
}
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : ejemplo

export const { useClientes, useFicha, useClienteDeMesa } = puerto

/** Lo que se le pide al servidor y contesta cómo salió. En la demostración, nada: ahí el alta es la de la sesión, y no se ofrece corregir, unir ni borrar. */
type ConElMotor = Pick<typeof motor, 'altaCliente' | 'nuevoEnLaCuenta' | 'corregirCliente' | 'unirClientes' | 'borrarCliente'>
export const conElMotor: ConElMotor | null = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? motor : null
