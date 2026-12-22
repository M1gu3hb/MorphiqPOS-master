import { usePrefs } from '~/site/prefs'

/** Para enseñar «encima» y «presionado» en la muestra sin cursor: el CSS los trata como si fueran reales. */
export type Forzar = 'encima' | 'presionado'

/** `true` con «calma» (el reduced motion también la fuerza): nada se desplaza ni late. */
export const useCalma = () => usePrefs().movimiento === 'calma'
