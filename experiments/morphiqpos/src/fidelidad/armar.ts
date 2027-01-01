import { useMemo, useState } from 'react'

import { CATEGORIAS } from '~/data/menu'

import type { Guardado } from './cara/estilos'
import { useArmarVivo } from './datos/armar-viva'
import type { Movimiento, Programa } from './datos/tipos'
import type { ComoVa } from './datos/vista'
import { nombreDe, useFrecuentes, usePuertaDelNegocio } from './usa'

// LO QUE ARMA QUIEN DIRIGE, en Configuración → Cliente frecuente: las reglas, cómo se ve y cómo va. En la demostración vive en este
// aparato; con el motor, en el servidor (datos/armar-viva.ts).

export type Todo = Readonly<{ programa: Programa; cara: Guardado }>
/** `otra`: después se cambió otra cosa y va con ésa. `como-estaba`: no se guardó, ya se dijo por qué y se ve lo que hay. */
export type Queda = 'si' | 'no' | 'otra' | 'como-estaba'
export type DelRegistro = Pick<Movimiento, 'id' | 'cuando' | 'que' | 'de' | 'cuanto' | 'tarjeta' | 'quien' | 'motivo' | 'consumo'> & Readonly<{ premio?: Readonly<{ nombre: string }> }>
export type Armar = Readonly<{
  /** Lo que se está poniendo se ve al instante; guardarlo va detrás. */
  a: Todo
  guarda: (nuevo: Todo) => Promise<Queda>
  /** Todavía no llega lo suyo, y por qué si no va a llegar. */
  espera: boolean
  porque: string | null
  /** Lo ve y no lo cambia: el gerente de turno. */
  soloVe: boolean
  /** Las de la carta: cuáles no suman. */
  secciones: readonly Readonly<{ id: Programa['fuera'][number]; nombre: string }>[]
  comoVa: ComoVa | null
  registro: readonly DelRegistro[]
  /** De aquí sale su cuenta de siempre. */
  movimientos: readonly Pick<Movimiento, 'que' | 'consumo'>[]
  deQuien: (tarjeta: string) => string
  quien: (id: string) => string
  /** Trae los de antes. Nulo: ya están todos. */
  mas: (() => void) | null
  /** Con ese cambio, a alguien se le mueve lo que ya juntó: lo decide quien dirige. */
  pregunta: Readonly<{ frase: string; di: (si: boolean) => void }> | null
}>

function useDeMuestra(): Armar {
  const { estado, cara } = useFrecuentes()
  const puerta = usePuertaDelNegocio()
  const [ahora, setAhora] = useState<Todo | null>(null)
  const { programa } = estado
  const guarda = async (nuevo: Todo): Promise<Queda> => {
    setAhora(nuevo)
    const rs = await Promise.all([nuevo.cara === cara ? null : puerta.guardarCara(nuevo.cara), nuevo.programa === programa ? null : puerta.guardar(nuevo.programa)])
    if (!rs.every((r) => !r || r.ok)) return 'no'
    setAhora((x) => (x === nuevo ? null : x))
    return 'si'
  }
  const comoVa = useMemo(() => puerta.comoVa(), [estado, puerta])
  const registro = useMemo(() => puerta.registro(), [estado, puerta])
  return {
    a: ahora ?? { programa, cara },
    guarda,
    espera: false,
    porque: null,
    soloVe: false,
    secciones: CATEGORIAS,
    comoVa,
    registro,
    movimientos: estado.movimientos,
    deQuien: (id) => estado.tarjetas.find((t) => t.id === id)?.nombre || 'Una tarjeta borrada',
    quien: nombreDe,
    mas: null,
    pregunta: null,
  }
}

/** `va`: está abierta «Cómo va». */
export const useArmar: (va: boolean) => Armar = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useArmarVivo : useDeMuestra
