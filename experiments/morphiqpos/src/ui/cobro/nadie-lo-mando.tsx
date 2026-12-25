import { ChefHatIcon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { esDeLlevar } from '~/data/llevar'
import { platillo, resumenDe, valorDe, type Linea } from '~/data/menu'
import { mxn } from '~/data/restaurante'
import { laMesa } from '~/site/nombres'

import { Boton } from '../controles'
import { Estado } from '../estado'
import { Hoja } from '../hoja'

/** Lo que falta decidir, y cuánto se cobraría en cada caso. `cobra: false`: se decide y ya; todavía no alcanza, o no queda nada que cobrar. */
export type PorDecidir = {
  lineas: readonly Linea[]
  /** Quién pidió cada renglón. */
  quienes?: ReadonlyMap<string, readonly { nombre: string }[]>
  /** Todo se acabó: a cocina no puede ir nada. */
  seAcabo: boolean
  /** Después de esto falta decidir algo más. */
  sigue: boolean
  /** Ya hay dinero de por medio: lo que se acabó también se puede dejar en la cuenta. */
  pagaron: boolean
  si: { monto: number; cobra: boolean }
  sin: { monto: number; cobra: boolean }
}
type Props = {
  abierta: boolean
  mesa: number
  decide: PorDecidir
  alCerrar: () => void
  alMandar: () => void
  alQuitar: () => void
  alDejar: () => void
}

/**
 * NADIE LO MANDÓ. Se tocó «Cobrar» y en la cuenta hay algo que la mesa pidió desde sus teléfonos (o que lleva la bolsa) y nunca
 * salió a cocina. Al cobrar, la cuenta se cierra y ya no le llegaría a nadie: aquí se decide, y de ese mismo toque se cobra.
 */
export function NadieLoMando({ abierta, mesa, decide, alCerrar, alMandar, alQuitar, alDejar }: Props) {
  // Mientras se va, sigue diciendo lo último que dijo.
  const [visto, setVisto] = useState(decide)
  if (abierta && visto !== decide) setVisto(decide)
  const { lineas, quienes, seAcabo, pagaron, si, sin } = visto
  const bolsa = esDeLlevar(mesa)
  const dice = (que: string, { monto, cobra }: PorDecidir['si']) =>
    cobra ? (
      <>
        {que} y cobrar <span className="font-normal tabular-nums opacity-80">· {mxn(monto)}</span>
      </>
    ) : (
      que
    )
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={seAcabo ? `${bolsa ? 'Esta bolsa lleva' : 'La mesa pidió'} esto y se acabó` : bolsa ? 'Esta bolsa lleva esto y nadie lo ha mandado' : 'La mesa pidió esto y nadie lo ha mandado'}
      nota={seAcabo ? `Está en la cuenta de ${laMesa(mesa)} y ya no puede salir.` : `Está en la cuenta de ${laMesa(mesa)}, pero no ha salido a cocina.`}
      pie={
        <>
          <Boton tono={seAcabo && !pagaron ? 'primario' : 'secundario'} className="w-full" onClick={alQuitar}>
            {dice('Quitarlo', sin)}
          </Boton>
          {(!seAcabo || pagaron) && (
            <Boton antes={seAcabo ? undefined : ChefHatIcon} className="w-full" onClick={seAcabo ? alDejar : alMandar}>
              {dice(seAcabo ? 'Dejarlo' : 'Mandarlo', si)}
            </Boton>
          )}
        </>
      }
    >
      <ul className="divide-y divide-raya">
        {lineas.map((l) => {
          const detalle = [quienes?.get(l.id)?.map((q) => q.nombre).join(' y '), resumenDe(l)].filter(Boolean).join(' · ')
          return (
            <li key={l.id} className="flex items-baseline gap-3 py-3 text-[1.0625rem]">
              <span className="w-6 shrink-0 font-medium tabular-nums">{l.cantidad}</span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{platillo(l.platillo).nombre}</span>
                {detalle && <span className="mt-0.5 block text-[0.9375rem] text-pretty text-suave">{detalle}</span>}
                {!seAcabo && platillo(l.platillo).agotado && (
                  <Estado tono="mal" className="mt-1">
                    Se acabó: no sale
                  </Estado>
                )}
              </span>
              <span className="shrink-0 tabular-nums">{l.cortesia ? 'Cortesía' : mxn(valorDe(l))}</span>
            </li>
          )
        })}
      </ul>
    </Hoja>
  )
}
