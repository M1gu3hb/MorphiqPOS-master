import { Refresh01Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import type { Fase } from '~/site/idavuelta'

import { cx, Ico, vars, type IconoDe } from './base'
import { Boton } from './controles'

// IDA Y VUELTA, dibujada (ronda 5). Lo que significa cada estado está en site/idavuelta.ts; aquí, cómo se ve.
// Tres piezas que usan la cocina, la terminal de tarjeta, el recibo y el resumen del corte:
//   <Recorrido>    quien manda ┄ trazo punteado ┄ receptor de vidrio ━ canal ━ final
//   <Sello>        lo mismo en una cuenta de vidrio (una mesa del mapa, la píldora, un renglón)
//   <EstadoVuelta> la línea que lo dice con palabras, con «Reintentar» si no llegó
// El movimiento es de partes/idavuelta.css: aquí sólo se pone la fase.

/** El anillo de 16 puntos: con este largo, cada punto y su hueco miden 2π/… lo que el CSS espera (6.283). */
const VUELTA_16 = 100.53

export type RecorridoProps = {
  fase: Fase
  /** Lo que ya está hecho de `encurso`, de 0 a 1. */
  avance?: number
  /** Quién recibe (la cocina, la terminal) y cómo se ve cuando terminó (el pase, el pago aprobado). */
  receptor: IconoDe
  final: IconoDe
  /** Cómo lo lee un lector de pantalla: «Mesa 5: en preparación, 2 de 4». */
  dice: string
  /** El id de lo que viaja: quien avisa sabe así si ya se está viendo (`[data-ronda]`). */
  ronda?: string
  /** Lo que tarda en salir la cuenta (ms): cuando una gota trae el envío desde el botón. */
  espera?: number
  talla?: 'normal' | 'chica'
  className?: string
}

export function Recorrido({ fase, avance = 0, receptor, final, dice, ronda, espera = 0, talla = 'normal', className }: RecorridoProps) {
  return (
    <div role="img" aria-label={dice} className={cx('a-rec', className)} data-fase={fase} data-talla={talla} data-ronda={ronda} style={vars({ '--a-rec-avance': fase === 'listo' ? 1 : Math.max(0, Math.min(1, avance)), '--a-rec-espera': `${espera}ms` })}>
      <span className="a-rec-origen" data-rec-origen="" />
      <span className="a-rec-tramo">
        <span className="a-rec-puntos" />
        <span className="a-rec-hilo" />
        <span className="a-rec-lleva">
          <span className="a-rec-cuenta" />
        </span>
      </span>
      <span className="a-rec-parada a-rec-receptor" data-rec-receptor="">
        <svg className="a-rec-orbita" viewBox="0 0 42 42" aria-hidden>
          <circle cx="21" cy="21" r="20" pathLength={VUELTA_16} />
        </svg>
        <Ico icon={receptor} size={18} />
      </span>
      <span className="a-rec-tramo">
        <span className="a-rec-canal">
          <span className="a-rec-lleno" />
        </span>
      </span>
      <span className="a-rec-parada a-rec-final" data-rec-final="">
        <Ico icon={final} size={18} />
      </span>
    </div>
  )
}

export type SelloProps = {
  fase: Fase
  avance?: number
  /** El ícono de quien recibe; `final`, el de cuando terminó; `fallo`, el de cuando no llegó. */
  icono: IconoDe
  final?: IconoDe
  fallo?: IconoDe
  talla?: 'chica' | 'normal' | 'grande'
  className?: string
}

/** La ida y vuelta en una cuenta de vidrio: su anillo dice en qué va. Es decoración: el texto de al lado lo dice. */
export function Sello({ fase, avance = 0, icono, final, fallo, talla = 'normal', className }: SelloProps) {
  const cual = fase === 'listo' ? (final ?? icono) : fase === 'fallo' ? (fallo ?? icono) : icono
  return (
    <span aria-hidden className={cx('a-sello', className)} data-fase={fase} data-talla={talla} style={vars({ '--a-rec-avance': Math.max(0, Math.min(1, avance)) })}>
      <svg className="a-sello-anillo" viewBox="0 0 30 30">
        <circle className="a-sello-via" cx="15" cy="15" r="14" pathLength={VUELTA_16} />
        <circle className="a-sello-arco" cx="15" cy="15" r="14" pathLength={100} />
      </svg>
      <span key={fase === 'listo' ? 'listo' : fase === 'fallo' ? 'fallo' : 'va'} className="a-sello-icono">
        <Ico icon={cual} size={14} />
      </span>
    </span>
  )
}

export type Dicho = {
  titulo: string
  detalle?: ReactNode
  tono?: 'alerta' | 'bien'
}

/**
 * La línea de estado de una ida y vuelta: qué pasa y, si hace falta, qué hacer. `delante` es su ícono o su sello
 * (sin él, cuando va debajo de un recorrido que ya lo dibuja).
 * Va dentro de un `role="status"` de quien la usa: cada cambio se lee una vez, entero.
 */
export function EstadoVuelta({ dicho, delante, clave, alReintentar, accion, className }: { dicho: Dicho; delante?: ReactNode; clave?: string | number; alReintentar?: () => void; accion?: ReactNode; className?: string }) {
  return (
    <div key={clave ?? dicho.titulo} className={cx('a-vuelta-estado', className)} data-tono={dicho.tono} data-solo={delante ? undefined : ''}>
      {delante && <span className="a-vuelta-icono grid place-items-center">{delante}</span>}
      <div className="a-vuelta-dice">
        <span>
          <span className="block text-[0.875rem] font-medium text-pretty">{dicho.titulo}</span>
          {dicho.detalle && <span className="a-etiqueta block text-pretty">{dicho.detalle}</span>}
        </span>
        {alReintentar && (
          <Boton tono="secundario" talla="chico" antes={Refresh01Icon} onClick={alReintentar}>
            Reintentar
          </Boton>
        )}
        {accion}
      </div>
    </div>
  )
}
