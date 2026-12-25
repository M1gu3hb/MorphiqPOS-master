import { Add01Icon, MinusSignIcon } from '@hugeicons/core-free-icons'
import { useId, type MouseEvent, type ReactNode } from 'react'

import { cuantoFalta, horaDe, MINUTO_AHORA } from '~/data/llevar'
import { momento } from '~/momentos'
import { cx, Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
import { CAMPO } from '~/ui/entradas'
import { Tarjeta } from '~/ui/tarjeta'

import { RelojPrometido } from './reloj'

// LOS DATOS DE UNA BOLSA: a nombre de quién, su teléfono, para qué hora y cuándo paga. Es la misma ficha al armarla y al
// corregirla; mientras se llena, la etiqueta de la bolsa se va escribiendo.

export type Cuando = 'recoger' | 'ahora'
export type Borrador = { nombre: string; telefono: string; para: number; paga: Cuando }

const PASO_HORA = 5
/** Una hora que ya pasó no se promete: el servidor tampoco la acepta. */
const primeraHora = () => Math.ceil((MINUTO_AHORA + 1) / PASO_HORA) * PASO_HORA
export const horaQueSePuede = (m: number) => Math.max(primeraHora(), m)
export const conEspacios = (t: string) => t.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3')

const PAGA = [
  { value: 'recoger' as Cuando, label: 'Al recoger' },
  { value: 'ahora' as Cuando, label: 'Ahora' },
]

export function DatosDeLaBolsa({ b, alCambiar, conPago = false, children }: { b: Borrador; alCambiar: (b: Borrador) => void; /** Sólo al armarla: después lo dice su cuenta. */ conPago?: boolean; /** Los botones. */ children: ReactNode }) {
  const id = useId()
  const mueve = (d: number) => (e: MouseEvent<HTMLElement>) => {
    const para = horaQueSePuede(b.para + d)
    if (para === b.para) return
    momento('cantidad', { desde: e.currentTarget })
    alCambiar({ ...b, para })
  }
  return (
    <Tarjeta i={1} className="b-ficha b-nueva">
      <div className="b-campos">
        <div>
          <label htmlFor={`${id}-n`} className="a-etiqueta">
            A nombre de
          </label>
          <input id={`${id}-n`} type="text" name="nombre" autoComplete="off" spellCheck={false} maxLength={60} value={b.nombre} onChange={(e) => alCambiar({ ...b, nombre: e.target.value })} className={cx(CAMPO, 'mt-2')} />
        </div>
        <div>
          <label htmlFor={`${id}-t`} className="a-etiqueta">
            Teléfono
          </label>
          <input id={`${id}-t`} type="tel" name="telefono" inputMode="tel" autoComplete="off" maxLength={20} value={b.telefono} placeholder="Opcional" onChange={(e) => alCambiar({ ...b, telefono: e.target.value })} className={cx(CAMPO, 'mt-2 tabular-nums')} />
        </div>
      </div>
      <div className="b-hora-fila">
        <RelojPrometido para={b.para} prisa="bien" talla={76} />
        <div role="group" aria-label="Para qué hora" className="b-hora">
          <button type="button" className="a-contador-tecla" aria-label={`${PASO_HORA} minutos antes`} aria-disabled={b.para <= primeraHora() || undefined} onClick={mueve(-PASO_HORA)}>
            <Ico icon={MinusSignIcon} size={18} stroke={1.8} />
          </button>
          <output className="b-hora-valor" aria-live="polite">
            {horaDe(b.para)}
            <span>en {cuantoFalta(b.para)}</span>
          </output>
          <button type="button" className="a-contador-tecla" aria-label={`${PASO_HORA} minutos después`} onClick={mueve(PASO_HORA)}>
            <Ico icon={Add01Icon} size={18} stroke={1.8} />
          </button>
        </div>
      </div>
      {conPago && (
        <div className="b-paga b-paga-elige">
          <span>Paga</span>
          <Segmentado etiqueta="Cuándo paga" opciones={PAGA} valor={b.paga} alCambiar={(paga) => alCambiar({ ...b, paga })} talla="md" />
        </div>
      )}
      <footer className="b-ficha-pie b-nueva-pie">{children}</footer>
    </Tarjeta>
  )
}
