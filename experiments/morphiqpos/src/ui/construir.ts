import { useState } from 'react'

import { animacionActiva } from '~/site/prefs'

// «La pantalla se arma por secciones» (panel → Movimiento → «Pantalla por secciones»).
//
// Cada tarjeta entra en dos tiempos: primero su cristal (la silueta) y, un instante después, lo de
// adentro (etiquetas, luego cifras) se revela dentro de él. En qué orden llegan las tarjetas lo decide el
// `i` de cada una en su pantalla (0 es lo primero que importa; los que comparten número llegan juntos):
//
//   Inicio   titular 0-3 · pantallas 4-8 por filas · resumen 8
//   Mesas    plano 0 (con el título) · resumen de la mesa 1
//   Orden    título y categorías 0 · primera fila de la carta y la comanda 1 · el resto de la carta 2-3
//   Cobrar   total 0 · forma de pago 1 · propina 2 · dividir 3 · la cuenta 4
//   Cocina   cuántas hay 0 · filtros 1 · comandas de la más vieja a la más nueva 1-8
//   Corte    esperado 0 · efectivo del cajón 1 · conteo 2 · mañana y cierre 3
//
// Los tiempos están en `partes/construccion.css` (`--a-c-paso`, `--a-c-tope`, `--a-c-adentro`).
// El interruptor se lee UNA vez, al montar la pieza: encenderlo o apagarlo con la pantalla abierta no
// repite nada. Apagado, en «calma» o con la página oculta: la entrada de siempre (`a-entra`).

/** `true` si esta pieza se arma por secciones. Es estable mientras la pieza viva. */
export function useConstruye(): boolean {
  const [on] = useState(() => typeof document !== 'undefined' && animacionActiva('construccion'))
  return on
}
