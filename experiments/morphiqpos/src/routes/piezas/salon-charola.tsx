import { Add01Icon } from '@hugeicons/core-free-icons'
import type { PointerEvent } from 'react'

import { nuevaMesa } from '~/data/acomodo'
import type { Forma } from '~/data/salon'
import { cx } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { MesaObjeto } from '~/ui/mesa'

// Con qué se agrega: las cuatro formas, a la medida del plano, y el único botón negro de la pantalla.

export type DeCharola = { forma: Forma; sillas: number }
export const FORMAS: readonly (DeCharola & { dicho: string })[] = [
  { forma: 'redonda', sillas: 4, dicho: 'Mesa redonda' },
  { forma: 'cuadrada', sillas: 4, dicho: 'Mesa cuadrada' },
  { forma: 'larga', sillas: 6, dicho: 'Mesa larga' },
  { forma: 'banco', sillas: 1, dicho: 'Banco de barra' },
]
// Su nombre es el de la forma: lo dice el lector de pantalla, no se dibuja.
const MUESTRAS = FORMAS.map((f, i) => ({ ...f, mesa: { ...nuevaMesa(-1 - i, '', f.forma, f.sillas), nombre: f.dicho } }))

/** Se tocan para que caigan solas o se arrastran a su lugar. */
export function Charola({ enMano, alAnadir, alLlevar }: { enMano?: Forma; alAnadir: (cual?: DeCharola) => void; alLlevar: (e: PointerEvent<HTMLElement>, cual: DeCharola) => void }) {
  return (
    <div className="sl-charola">
      <div role="group" aria-label="Formas" className="sl-formas">
        {MUESTRAS.map(({ mesa, forma, sillas }) => (
          <span key={forma} className={cx('sl-forma', enMano === forma && 'sl-en-mano')} onPointerDown={(e) => alLlevar(e, { forma, sillas })}>
            <MesaObjeto mesa={mesa} alElegir={() => alAnadir({ forma, sillas })} />
          </span>
        ))}
      </div>
      <Boton className="w-full justify-center" antes={Add01Icon} onClick={() => alAnadir()}>
        Añadir mesa
      </Boton>
    </div>
  )
}
