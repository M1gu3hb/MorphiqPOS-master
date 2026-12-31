import type { ButtonHTMLAttributes, ReactNode, RefAttributes } from 'react'

import { GlassLayer, GlassTabs, type GlassTabOption } from '@/components/liquid-glass'
import { Enlace } from '~/site/router'
import { usePrefs } from '~/site/prefs'
import type { RutaId } from '~/site/routes'

import { antesDeCambiar } from './cambia'
import { cx, Ico, type IconoDe } from './base'
import { useCalma } from './superficies-base'

// Botones, píldoras y el control segmentado. El botón líquido y el segmentado son vidrio del kit
// Liquid Glass (experimento 002), importado tal cual: aquí sólo se visten con los tokens del POS.

// ─── Píldoras ───────────────────────────────────────────────────────────────
// Sólo contexto con material (hundida, cristal, acento, sólida). Los estados y las comparaciones viven en
// ui/estado.tsx, sin ficha ni punto (ronda 3).

export type TonoPildora = 'neutro' | 'acento' | 'solido' | 'cristal'

export function Pildora({ tono = 'neutro', talla, icono, className, children }: { tono?: TonoPildora; talla?: 'grande'; icono?: IconoDe; className?: string; children: ReactNode }) {
  return (
    <span className={cx('a-pildora', className)} data-tono={tono} data-talla={talla}>
      {icono && <Ico icon={icono} size={13} stroke={2} />}
      {children}
    </span>
  )
}

// ─── Botones ────────────────────────────────────────────────────────────────

export type BotonProps = {
  tono?: 'primario' | 'acento' | 'secundario' | 'fantasma'
  talla?: 'chico'
  /** Un ícono al final, dentro de su propio círculo (botón dentro del botón). */
  icono?: IconoDe
  /** Un ícono al principio, suelto. */
  antes?: IconoDe
  /** Está trabajando: ocupa el mismo ancho, muestra un indicador y no acepta clics. */
  cargando?: boolean
  /** Para la muestra: enseña «encima» o «presionado» sin cursor. */
  forzar?: 'encima' | 'presionado'
} & ButtonHTMLAttributes<HTMLButtonElement> &
  RefAttributes<HTMLButtonElement>

type Vestido = Pick<BotonProps, 'tono' | 'talla' | 'icono' | 'antes' | 'cargando' | 'forzar'>

/** El indicador de «cargando»: un arco que gira (quieto en calma), sobre el texto, que se apaga sin cambiar de ancho. */
const Giro = () => <span aria-hidden className="a-giro" />

function Relleno({ tono, talla, icono, antes, children }: Vestido & { children: ReactNode }) {
  return (
    <>
      {antes && <Ico icon={antes} size={18} />}
      {children}
      {icono && (
        <span
          aria-hidden
          className={cx('a-boton-icono', talla === 'chico' ? 'size-7' : 'size-9')}
          data-de={tono}
        >
          <Ico icon={icono} size={talla === 'chico' ? 15 : 17} />
        </span>
      )}
    </>
  )
}

export function Boton({ tono = 'primario', talla, icono, antes, cargando, forzar, className, children, type = 'button', onClick, ...resto }: BotonProps) {
  return (
    <button
      type={type}
      className={cx('a-boton group', icono && 'pr-1.5!', className)}
      data-tono={tono}
      data-talla={talla}
      data-cargando={cargando ? '' : undefined}
      data-forzar={forzar}
      aria-busy={cargando || undefined}
      onClick={cargando ? undefined : onClick}
      {...resto}
    >
      <span className="a-boton-contenido">
        <Relleno tono={tono} talla={talla} icono={icono} antes={antes}>
          {children}
        </Relleno>
      </span>
      {cargando && <Giro />}
    </button>
  )
}

/** El mismo botón cuando lo único que hace es llevar a otra pantalla: es un enlace, así que también se abre en otra pestaña. */
export function BotonEnlace({ a, tono = 'primario', talla, icono, antes, cargando, forzar, className, children }: Vestido & { a: RutaId; className?: string; children: ReactNode }) {
  return (
    <Enlace a={a} className={cx('a-boton group', icono && 'pr-1.5!', className)} data-tono={tono} data-talla={talla} data-cargando={cargando ? '' : undefined} data-forzar={forzar} aria-busy={cargando || undefined}>
      <span className="a-boton-contenido">
        <Relleno tono={tono} talla={talla} icono={icono} antes={antes}>
          {children}
        </Relleno>
      </span>
      {cargando && <Giro />}
    </Enlace>
  )
}

/** El mismo botón cuando lo que hace es bajar un archivo de fuera del POS (la app de Android): un enlace de verdad. */
export function BotonFuera({ href, descargar, tono = 'primario', talla, icono, antes, className, children, onClick }: Vestido & { href: string; descargar?: string; className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <a href={href} download={descargar} rel="noopener" className={cx('a-boton group', icono && 'pr-1.5!', className)} data-tono={tono} data-talla={talla} onClick={onClick}>
      <span className="a-boton-contenido">
        <Relleno tono={tono} talla={talla} icono={icono} antes={antes}>
          {children}
        </Relleno>
      </span>
    </a>
  )
}

/**
 * El botón de vidrio líquido sobre el gradiente vivo. Es `GlassLayer` del kit con `live`: el vidrio vuelve
 * a mirar la página en cada cuadro, así que refracta la malla mientras respira y lo que pase por detrás.
 * Antes de que el vidrio dibuje (y sin WebGL2, y en la versión ligera) se ve como cristal lechoso del POS.
 */
export function BotonLiquido({
  icono,
  className,
  children,
  type = 'button',
  vivo = true,
  cargando,
  forzar,
  a,
  onClick,
  ...resto
}: {
  icono?: IconoDe
  vivo?: boolean
  /** Está trabajando: mismo ancho, indicador encima y sin clics. */
  cargando?: boolean
  forzar?: 'encima' | 'presionado'
  /** Si lo único que hace es llevar a otra pantalla: se pinta como enlace. */
  a?: RutaId
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const clases = cx(
    'a-flotante a-liquido inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-[0.9375rem] font-medium whitespace-nowrap text-tinta select-none',
    className,
  )
  // Apagado no lleva lente: una lente quieta refracta un cuadro viejo (texto fantasma) y su filo se ve
  // encendido. Queda el material mate del CSS, también con `aria-disabled` (el botón que dice lo que falta).
  const apagado = !!resto.disabled || resto['aria-disabled'] === true || resto['aria-disabled'] === 'true'
  const calma = useCalma()
  const { version } = usePrefs()
  const dentro = (
    <>
      {!apagado && version === 'completa' && <GlassLayer material="clear" live={vivo} blur={3} tint={0.16} swell={!calma} pull={!calma} />}
      <span className="a-liquido-texto relative z-10 inline-flex items-center gap-2">
        {children}
        {icono && <Ico icon={icono} size={18} />}
      </span>
      {cargando && <Giro />}
    </>
  )
  if (a !== undefined)
    return (
      <Enlace a={a} data-glass-host="" data-vidrio="" data-cargando={cargando ? '' : undefined} data-forzar={forzar} aria-busy={cargando || undefined} className={clases}>
        {dentro}
      </Enlace>
    )
  return (
    <button type={type} data-glass-host="" data-vidrio="" data-cargando={cargando ? '' : undefined} data-forzar={forzar} aria-busy={cargando || undefined} className={clases} onClick={cargando ? undefined : onClick} {...resto}>
      {dentro}
    </button>
  )
}

// ─── Control segmentado ─────────────────────────────────────────────────────

const nada = () => {}

/** El segmentado del kit: la selección viaja como una lente de vidrio líquido. */
export function Segmentado<T extends string>({
  opciones,
  valor,
  alCambiar,
  etiqueta,
  talla = 'lg',
  deshabilitado,
  className,
}: {
  opciones: readonly GlassTabOption<T>[]
  valor: T
  alCambiar: (v: T) => void
  etiqueta: string
  talla?: 'sm' | 'md' | 'lg'
  /** No cambia, pero sigue ahí para el teclado y el lector (`aria-disabled`); se ve atenuado y legible. */
  deshabilitado?: boolean
  className?: string
}) {
  const cambia = (v: T) => {
    const lugar = (x: T) => opciones.findIndex((o) => o.value === x)
    antesDeCambiar(lugar(v) - lugar(valor))
    alCambiar(v)
  }
  const tabs = (
    <GlassTabs
      aria-label={etiqueta}
      options={opciones}
      value={valor}
      onValueChange={deshabilitado ? nada : cambia}
      size={talla}
      highlightClassName="bg-white shadow-[0_1px_2px_rgb(var(--a-sombra)/0.14),0_4px_10px_-4px_rgb(var(--a-sombra)/0.2)] dark:bg-[#5a473b] dark:shadow-none"
      className={cx('a-segmentado', className)}
    />
  )
  return deshabilitado ? (
    <span role="group" aria-label={etiqueta} aria-disabled="true" className="a-inerte inline-flex">
      {tabs}
    </span>
  ) : (
    tabs
  )
}
