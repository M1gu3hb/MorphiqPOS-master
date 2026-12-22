import { useMemo, type ReactNode } from 'react'

import { GlassLayer, type GlassOptics } from '@/components/liquid-glass'
import { useEfectivo } from '~/site/prefs'

import { cx, Orden, vars } from './base'
import { useConstruye } from './construir'

// Ficha de vidrio líquido (ronda 2): una de las cuatro fichas pequeñas del dashboard hecha con el vidrio
// del kit, que dobla la malla viva que hay detrás (refracción fuerte en el borde y franja cromática,
// como la referencia «finanzas»). Una de las cuatro va SÓLIDA, del color de la paleta, para que el
// vidrio tenga con qué contrastar.
//
// Tiene el mismo marco que `Tarjeta` (hueco → cristal con `a-entra`, mismo `--i` para el escalonado)
// y las mismas clases: con el interruptor apagado se ve idéntica a una `Tarjeta talla="ficha"`, y al
// encender o apagar sólo se monta o se desmonta la capa de vidrio (nada de la retícula se mueve).
//
// El vidrio se monta con su pantalla y la ficha no se deja ver hasta que dibujó (ui/vidrio-listo.ts); sin WebGL2
// es cristal lechoso de CSS.
//
// Medido en Chromium con WebGL por software (SwiftShader, un portátil cargado; mismas condiciones con y sin fichas,
// tres rondas): sin fichas 60 cuadros/s con la máquina libre; con las tres de vidrio sin `live` ≈ 12-14 quieto y ≈ 2 al
// desplazar; con `live` ≈ 2 siempre. Por eso el vidrio NO va en `live` (quieto cuesta 6-7 veces menos): las fichas sólo se
// refotografían cuando la página se mueve o cambia de tamaño, y la malla respira lento, así que no se nota. Al desplazar
// cuesta lo mismo que `live`, pero es pasajero. En una GPU real el costo es otro; lo apaga el modo Auto (nivel ≥ 1) y el panel.

/**
 * Óptica del vidrio de la ficha. `bezel`: la luz se dobla como en un bisel redondeado, recto hacia adentro
 * desde el borde, con dispersión (franja de color) y un hilo de luz en el filo. El centro queda casi plano
 * y con un velo lechoso (tint + desenfoque) para que el texto se lea sobre cualquier mancha de la malla.
 */
const OPTICA: GlassOptics = {
  bendMode: 'bezel',
  bendDepth: 0.55,
  refraction: 3,
  dispersion: 0.8,
  rimShine: 0.9,
  saturation: 1.45,
  frostMix: 1,
  frostEdge: 0.4,
  light: 1,
  shadow: 0,
  cursorLight: false,
  borderColor: '#ffffff',
  borderAlpha: 0.5,
  borderWidth: 1,
  dark: { tint: 0.4, tintColor: '#1b1410', borderAlpha: 0.4 },
}

export type FichaLiquidaProps = {
  /** Su lugar en el orden de entrada de la pantalla (igual que en `Tarjeta`). */
  i?: number
  /** Clases del hueco. */
  hueco?: string
  /** Clases del cristal: relleno y lo de adentro. */
  className?: string
  /** La ficha opaca, del color de la paleta: no lleva vidrio. */
  solida?: boolean
  /** El vidrio vuelve a mirar la página en cada cuadro (más caro; por defecto sólo al moverse y al cambiar de tamaño). */
  vivo?: boolean
  children: ReactNode
}

export function FichaLiquida({ i = 0, hueco, className, solida = false, vivo = false, children }: FichaLiquidaProps) {
  const { fichasLiquidas } = useEfectivo()
  const vidrio = fichasLiquidas && !solida
  const optica = useMemo(() => OPTICA, [])
  // Igual que `Tarjeta`: el cristal llega y luego se revela lo de adentro. Todo termina antes de que el vidrio despierte (TIEMPOS.vidrio), así que su primera foto ya ve la ficha en su sitio.
  const construye = useConstruye()
  return (
    <div className={cx('a-hueco', hueco)} data-construye={construye ? '' : undefined} data-silueta="" style={vars({ '--i': i })}>
      <Orden.Provider value={i}>
        <section
          className={cx('a-cristal a-entra a-ficha', className)}
          data-talla="ficha"
          data-material={solida && fichasLiquidas ? 'solido' : 'cristal'}
          data-ficha={fichasLiquidas ? (solida ? 'solida' : 'liquida') : undefined}
          data-glass-host={vidrio ? '' : undefined}
          data-brillo={fichasLiquidas ? 'no' : undefined}
          data-borde={fichasLiquidas ? 'no' : undefined}
        >
          {vidrio && <GlassLayer material="clear" live={vivo} blur={3} tint={0.16} swell={false} pull={false} optics={optica} />}
          {children}
        </section>
      </Orden.Provider>
    </div>
  )
}
