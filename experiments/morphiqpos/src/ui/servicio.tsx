import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { mxn } from '~/data/restaurante'

import { cx, Ico, type IconoDe } from './base'
import { Boton } from './controles'
import { Estado } from './estado'
import type { Forzar } from './superficies-base'

// La tarjeta de servicio: lo que el negocio tiene contratado («Terminal de cobro», «Facturación electrónica»…).
// Muestra el plan, el próximo cargo, su estado y una acción. Toda la tarjeta se toca (se hunde un poco) y la
// acción es el mismo gesto: el botón es el que lleva el foco y el nombre para el lector de pantalla.

export type EstadoServicio = 'activo' | 'pausado' | 'vencido'

const ESTADO = {
  activo: { tono: 'bien', texto: 'Activo' },
  pausado: { tono: 'neutro', texto: 'Pausado' },
  vencido: { tono: 'alerta', texto: 'Pago pendiente' },
} as const

export function Servicio({
  nombre,
  plan,
  precio,
  cargo,
  estado,
  icono,
  accion,
  alTocar,
  cargando,
  deshabilitado,
  forzar,
}: {
  nombre: string
  plan: string
  precio: number
  /** Cuándo es el próximo cargo («15 de diciembre»), o lo que explica que no hay. */
  cargo: string
  estado: EstadoServicio
  icono: IconoDe
  accion: string
  alTocar?: () => void
  cargando?: boolean
  deshabilitado?: boolean
  forzar?: Forzar
}) {
  if (cargando)
    return (
      <article role="status" className="a-cristal s-tarjeta s-servicio" data-cargando>
        <span className="sr-only">Cargando el servicio…</span>
        <div aria-hidden className="flex items-center gap-3">
          <span className="a-hueso size-11 rounded-[14px]" />
          <span className="a-hueso h-4 w-36 rounded-full" />
        </div>
        <span aria-hidden className="a-hueso mt-6 h-3 w-2/3 rounded-full" />
        <span aria-hidden className="a-hueso mt-3 h-3 w-1/2 rounded-full" />
        <span aria-hidden className="a-hueso mt-7 h-11 w-32 rounded-full" />
      </article>
    )
  const e = ESTADO[estado]
  const toca = () => !deshabilitado && alTocar?.()
  return (
    <article className="a-cristal s-tarjeta s-toca s-servicio" data-forzar={forzar} data-estado={estado} aria-disabled={deshabilitado || undefined} onClick={toca}>
      <div className="flex items-start justify-between gap-3">
        <span aria-hidden className="s-icono">
          <Ico icon={icono} size={22} />
        </span>
        <Estado tono={e.tono}>{e.texto}</Estado>
      </div>
      <h3 className="mt-5 text-[1.0625rem] leading-tight font-medium tracking-[-0.015em]">{nombre}</h3>
      <p className="a-etiqueta mt-1">{plan}</p>
      <dl className="s-datos">
        <div>
          <dt className="a-etiqueta">Cuota</dt>
          <dd className="tabular-nums">
            {mxn(precio)}
            <span className="a-etiqueta"> al mes</span>
          </dd>
        </div>
        <div>
          <dt className="a-etiqueta">Próximo cargo</dt>
          <dd className={cx(estado !== 'activo' && 'a-etiqueta')}>{cargo}</dd>
        </div>
      </dl>
      <Boton
        tono={estado === 'vencido' ? 'primario' : 'secundario'}
        talla="chico"
        icono={ArrowRight01Icon}
        disabled={deshabilitado}
        className="mt-5 self-start"
        onClick={(ev) => {
          ev.stopPropagation()
          toca()
        }}
      >
        {accion}
      </Boton>
    </article>
  )
}
