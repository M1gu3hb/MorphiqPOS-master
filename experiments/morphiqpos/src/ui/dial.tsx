import { Add01Icon, MinusSignIcon } from '@hugeicons/core-free-icons'

import { cx, Ico, vars } from './base'
import { Cifra } from './cifra'
import { useArco } from './perilla'

// El dial de temperatura: un anillo de marcas finas (la zona encendida va en el acento) y, detrás de la
// punta, un brillo que sigue al valor. El brillo es un degradado que gira (transform), no un filtro: es
// barato y se apaga con «brillo: no» o en calma (queda quieto en su sitio). Se gira arrastrando, con las
// flechas, o con los dos botones de abajo (44 px, para el dedo).

const ARCO = 300

export function Dial({
  valor,
  alCambiar,
  min,
  max,
  paso = 1,
  etiqueta,
  unidad = '°',
  texto,
  tamano = 232,
  marcas = 61,
  botones = true,
  deshabilitado,
  forzar,
  className,
}: {
  valor: number
  alCambiar: (v: number) => void
  min: number
  max: number
  paso?: number
  etiqueta: string
  /** Lo que va pegado a la cifra: «°», «°C». */
  unidad?: string
  /** Cómo se lee el valor en voz alta: «24 grados». */
  texto?: string
  tamano?: number
  marcas?: number
  /** Los botones de menos y más bajo el anillo. */
  botones?: boolean
  deshabilitado?: boolean
  forzar?: 'encima' | 'presionado'
  className?: string
}) {
  const { ref, arrastra, parte, giro, inicio, poner, gesto } = useArco({ valor, alCambiar, min, max, paso, arco: ARCO, deshabilitado })
  return (
    <div className={cx('a-dial', className)} data-forzar={forzar} data-deshabilitado={deshabilitado ? '' : undefined} style={vars({ '--tam': `${tamano}px` })}>
      <div
        ref={ref}
        role="slider"
        tabIndex={deshabilitado ? -1 : 0}
        aria-label={etiqueta}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={valor}
        aria-valuetext={texto}
        aria-orientation="vertical"
        aria-disabled={deshabilitado || undefined}
        data-arrastra={arrastra ? '' : undefined}
        className="a-dial-anillo"
        {...gesto}
      >
        <span aria-hidden className="a-dial-brillo" style={{ transform: `rotate(${giro}deg)` }} />
        <svg aria-hidden viewBox="-100 -100 200 200" className="a-dial-marcas">
          {Array.from({ length: marcas }, (_, k) => {
            const p = k / (marcas - 1)
            const enciende = p <= parte + 1e-6
            const cerca = Math.abs(p - parte) < 1.6 / (marcas - 1)
            const larga = k % 10 === 0
            return <line key={k} x1="0" y1={cerca ? -99 : larga ? -97 : -95} x2="0" y2={larga || cerca ? -84 : -88} transform={`rotate(${inicio + p * ARCO})`} data-enciende={enciende ? '' : undefined} data-cerca={cerca ? '' : undefined} />
          })}
        </svg>
        <span aria-hidden className="a-dial-centro">
          <Cifra valor={valor} sufijo={unidad} lectura={texto ?? `${valor}`} className="text-[3.25rem]" />
        </span>
      </div>
      {botones && (
        <div className="a-dial-botones">
          <button type="button" className="a-redondo" aria-label={`Bajar ${etiqueta}`} disabled={deshabilitado} aria-disabled={valor <= min || undefined} onClick={() => valor > min && poner(valor - paso)}>
            <Ico icon={MinusSignIcon} size={18} />
          </button>
          <button type="button" className="a-redondo" aria-label={`Subir ${etiqueta}`} disabled={deshabilitado} aria-disabled={valor >= max || undefined} onClick={() => valor < max && poner(valor + paso)}>
            <Ico icon={Add01Icon} size={18} />
          </button>
        </div>
      )}
    </div>
  )
}
