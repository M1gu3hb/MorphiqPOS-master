import type { ReactNode } from 'react'

import { momento } from '~/momentos'
import type { Ajustes } from '~/portal/datos/tipos'
import { Segmentado } from '~/ui/controles'

import { Grupo, Prende } from './portal-renglones'

// QUÉ SE PUEDE DESDE EL TELÉFONO: pedir, llamar, pedir la cuenta. Cada uno dice qué pasa en el restaurante cuando se usa.

/** La parte del portal que se enseña al cambiar algo. */
export type Donde = 'mesa' | 'cuenta' | 'valorar' | 'muelle'
type Props = { puede: Ajustes; guardado: (que: string) => ReactNode; /** Cambia uno y enseña dónde se nota. */ alPoner: (que: keyof Ajustes, si: Partial<Ajustes>, donde: Donde) => void }

const PIDE = [
  { value: 've', label: 'Sólo ve la carta' },
  { value: 'pide', label: 'También pide' },
] as const
const CONFIRMA = [
  { value: 'mesero', label: 'Su mesero' },
  { value: 'mesa', label: 'La mesa' },
] as const

const suena = (si: boolean) => momento(si ? 'encender' : 'apagar')

export function PanelPedido({ puede, guardado, alPoner }: Props) {
  return (
    <>
      <Grupo titulo="Desde su teléfono, el cliente" guardado={guardado('pide')}>
        <Segmentado
          etiqueta="Desde su teléfono, el cliente"
          opciones={PIDE}
          valor={puede.pide ? 'pide' : 've'}
          alCambiar={(v) => {
            momento('opcion')
            alPoner('pide', { pide: v === 'pide' }, v === 'pide' ? 'mesa' : 'muelle')
          }}
        />
      </Grupo>
      <Grupo titulo="¿Quién manda el pedido a la cocina?" guardado={guardado('confirma')} nota={!puede.pide ? 'Sólo cuando el cliente también pide.' : puede.confirma === 'mesero' ? 'Lo revisa con la mesa y lo manda.' : 'En cuanto lo piden, sale en Cocina. Si la mesa está libre, se abre sola.'} apagado={!puede.pide}>
        <Segmentado
          etiqueta="¿Quién manda el pedido a la cocina?"
          opciones={CONFIRMA}
          valor={puede.confirma}
          deshabilitado={!puede.pide}
          alCambiar={(v) => {
            momento('opcion')
            alPoner('confirma', { confirma: v }, 'mesa')
          }}
        />
      </Grupo>
      <Prende
        titulo="Llamar a su mesero"
        nota={puede.llamar ? 'La mesa pulsa en el mapa hasta que alguien va.' : 'Para llamar, levantan la mano.'}
        activo={puede.llamar}
        guardado={guardado('llamar')}
        alCambiar={(si) => {
          suena(si)
          alPoner('llamar', { llamar: si }, 'muelle')
        }}
      />
    </>
  )
}

/** La propina es la de Ventas y cobro. Aquí sólo se dice si también se deja desde el teléfono. */
export type PropinaDelNegocio = { activa: boolean; elige: 'mesa' | 'caja' | string; sugeridas: readonly number[] }
const enLista = (n: readonly number[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : `${n[0]}`)
const notaDePropina = (cuenta: boolean, p: PropinaDelNegocio) =>
  !p.activa ? 'Está apagada en Ventas y cobro.' : p.elige === 'caja' ? 'En Ventas y cobro la elige sólo la caja.' : !cuenta ? 'Se deja al pedir la cuenta.' : `Ofrece ${enLista(p.sugeridas)} %. Nada va elegido.`

export function PanelCuenta({ puede, propina, califica, guardado, alPoner, alCalificar }: Props & { propina: PropinaDelNegocio; califica: boolean; alCalificar: (si: boolean) => void }) {
  const sePuede = puede.cuenta && propina.activa && propina.elige !== 'caja'
  return (
    <>
      <Prende
        titulo="Pedir la cuenta"
        nota={puede.cuenta ? 'La mesa avisa en el mapa y su mesero la lleva.' : 'La piden a su mesero.'}
        activo={puede.cuenta}
        guardado={guardado('cuenta')}
        alCambiar={(si) => {
          suena(si)
          alPoner('cuenta', { cuenta: si }, si ? 'cuenta' : 'muelle')
        }}
      />
      <Prende
        titulo="Dejar propina"
        nota={notaDePropina(puede.cuenta, propina)}
        activo={puede.propina && sePuede}
        apagado={!sePuede}
        guardado={guardado('propina')}
        alCambiar={(si) => {
          suena(si)
          alPoner('propina', { propina: si }, 'cuenta')
        }}
      />
      <Prende
        titulo="Preguntar cómo estuvo"
        nota={califica ? 'Al pagar. Lo lees tú, no se publica.' : 'Al pagar, sólo se despide.'}
        activo={califica}
        guardado={guardado('calificar')}
        alCambiar={(si) => {
          suena(si)
          alCalificar(si)
        }}
      />
    </>
  )
}
