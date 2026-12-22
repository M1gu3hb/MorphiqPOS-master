import { Cifra } from './cifra'
import { Comparacion } from './estado'
import { Barras } from './graficas'
import { Area, Esqueleto, Vacia } from './graficas2'

import { cx } from './base'
import type { Forzar } from './superficies-base'

// La tarjeta de métrica: etiqueta, cambio contra la referencia, la cifra grande y una gráfica pequeña (área o barras).
// Toda la tarjeta se toca (se hunde un poco) para abrir el detalle. Reusa las gráficas del POS, que ya traen su entrada,
// su silueta de carga y su estado vacío.

export function Metrica({
  etiqueta,
  valor,
  prefijo,
  sufijo,
  decimales = 0,
  cambio,
  contra,
  datos,
  textos,
  marcas,
  grafica = 'area',
  alTocar,
  cargando,
  vacia,
  deshabilitada,
  forzar,
  className,
}: {
  etiqueta: string
  valor: number
  prefijo?: string
  sufijo?: string
  decimales?: 0 | 2
  cambio: number
  contra: string
  datos: readonly number[]
  textos?: readonly string[]
  marcas?: readonly string[]
  grafica?: 'area' | 'barras'
  alTocar?: () => void
  cargando?: boolean
  vacia?: string
  deshabilitada?: boolean
  forzar?: Forzar
  className?: string
}) {
  const toca = () => !deshabilitada && !cargando && alTocar?.()
  return (
    <article className={cx('a-cristal s-tarjeta s-toca s-metrica', className)} data-forzar={forzar} aria-disabled={deshabilitada || undefined} aria-busy={cargando || undefined} onClick={toca}>
      <h3 className="a-etiqueta">{etiqueta}</h3>
      {/* Etiqueta, cifra y luego cómo va contra antes: la comparación ya es una frase y se lee debajo del número, no apretada junto a la etiqueta. */}
      {/* La cifra se mide contra el ancho de la tarjeta: en tres columnas a 1024 baja un poco en vez de tocar el canto. */}
      <div className="@container mt-3">
        {cargando ? (
          <span aria-hidden className="a-hueso block h-10 w-40 rounded-[10px]" />
        ) : (
          <Cifra valor={valor} decimales={decimales} prefijo={prefijo} sufijo={sufijo} className="text-[min(2.5rem,22cqi)]" />
        )}
      </div>
      <div className="mt-1.5 min-h-[18px]">{cargando ? <span aria-hidden className="a-hueso block h-[18px] w-36 rounded-full" /> : <Comparacion cambio={cambio} contra={contra} />}</div>
      <div className="mt-5">
        {cargando ? (
          <Esqueleto forma={grafica === 'area' ? 'linea' : 'barras'} alto={72} />
        ) : datos.length === 0 ? (
          <Vacia texto={vacia ?? 'Aún no hay ventas que graficar.'} alto={72} />
        ) : grafica === 'area' ? (
          <Area datos={datos} textos={textos ?? datos.map(String)} marcas={marcas} ancho={300} alto={78} etiqueta={`${etiqueta}: tendencia`} />
        ) : (
          <Barras datos={datos} alto={64} grosor={7} etiqueta={`${etiqueta}: tendencia`} />
        )}
      </div>
      <button type="button" className="s-estira-sr" disabled={deshabilitada || cargando} onClick={(ev) => (ev.stopPropagation(), toca())}>
        Ver el detalle de {etiqueta}
      </button>
    </article>
  )
}
