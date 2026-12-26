import { useState } from 'react'

import { conPieza, cuantasSon, NINGUNA, valeEn, type Piezas } from '~/data/billetes'
import { teclear } from '~/ui/entradas'

// El conteo del cajón: se escribe el total, o se toca cada montón y se cuenta solo. Manda lo último que se usó; lo otro se
// conserva por si hay que volver a él.

const centavos = (n: number) => Math.round(n * 100) / 100

/** Lo primero que ya se había dicho antes de recargar, y lo que iba movido entonces. */
export type YaDicho = Readonly<{ contado: number; movido: number }>
/**
 * `movido`: todo lo que entró y salió del cajón hasta ahora. `aCiegas`: quien cuenta no ve lo que debe haber hasta que termina. `esperado`
 * nulo: el servidor no se lo ha dicho; se lo dice cuando recibe lo que contó (`alDecir`), y se acuerda de eso (`dicho`).
 */
export function useConteo({ esperado, movido, aCiegas, dicho, alDecir }: { esperado: number | null; movido: number; aCiegas: boolean; dicho?: YaDicho; alDecir?: (contado: number, piezas?: Piezas) => void }) {
  const [piezas, setPiezas] = useState<Piezas>(NINGUNA)
  const [total, setTotal] = useState('')
  const [manda, setManda] = useState<'total' | 'piezas'>('total')
  /** El montón que se está contando; `null`: se escribe el total. */
  const [elegida, setElegida] = useState<number | null>(null)
  /** Recién tocado: la primera tecla empieza otra cantidad. */
  const [limpia, setLimpia] = useState(true)
  /** Lo que iba movido cuando se empezó a contar: lo que salga después no obliga a contar otra vez. */
  const [marca, setMarca] = useState<number | null>(null)
  /** Lo primero que dijo antes de ver lo que debía haber. Se queda en el papel. */
  const [aqui, setAqui] = useState<number | null>(null)
  const primero = dicho?.contado ?? aqui

  const enPiezas = valeEn(piezas)
  const contado = manda === 'total' ? centavos(Number(total || 0)) : enPiezas
  const sinContar = manda === 'total' ? total === '' : cuantasSon(piezas) === 0
  const salio = marca === null ? 0 : centavos(movido - marca)
  const hay = centavos(contado + salio)
  const visto = esperado !== null && (!aCiegas || primero !== null)

  // Se recargó después de contar a ciegas: sigue en lo que dijo. Una vez: «Contar otra vez» empieza de cero.
  const [retomado, setRetomado] = useState(false)
  if (dicho && !retomado) {
    setRetomado(true)
    if (sinContar) {
      setTotal(String(dicho.contado))
      setMarca(dicho.movido)
    }
  }

  const elegir = (valor: number | null) => {
    setElegida(valor)
    setLimpia(true)
  }
  const poner = (valor: number, n: number) => {
    if (sinContar) setMarca(movido)
    setManda('piezas')
    setElegida(valor)
    setPiezas((p) => conPieza(p, valor, n))
  }
  const pulsar = (tecla: string) => {
    if (elegida === null) {
      if (sinContar) setMarca(movido)
      setManda('total')
      setTotal((t) => teclear(limpia && manda === 'piezas' ? '' : t, tecla))
      return setLimpia(false)
    }
    if (tecla === '.') return
    const ahora = limpia && tecla !== 'borrar' ? '' : String(piezas[elegida] ?? '')
    poner(elegida, Number(tecla === 'borrar' ? ahora.slice(0, -1) : ahora + tecla))
    setLimpia(false)
  }
  const vaciar = () => {
    setPiezas(NINGUNA)
    setTotal('')
    setMarca(null)
    setManda('total')
    elegir(null)
  }
  return {
    piezas,
    /** Lo que valen juntas, manden o no. */
    enPiezas,
    total,
    manda,
    elegida,
    elegir,
    /** Uno más o uno menos de esa; queda elegida, y el teclado escribe cuántas. */
    sumar: (valor: number, n: number) => {
      poner(valor, (piezas[valor] ?? 0) + n)
      setLimpia(true)
    },
    pulsar,
    /** Vuelve a contar lo del cajón, sin tocarlo. */
    usarPiezas: () => setManda('piezas'),
    vaciar,
    contado,
    salio,
    hay,
    sinContar,
    visto,
    primero,
    diferencia: esperado === null ? 0 : centavos(hay - esperado),
    /** Cada pieza, si se contó así y no se ha movido nada desde entonces. */
    suyas: manda === 'piezas' && salio === 0 ? piezas : undefined,
    yaConte: () => (alDecir ? alDecir(hay, manda === 'piezas' && salio === 0 ? piezas : undefined) : setAqui((p) => p ?? hay)),
  }
}
export type ElConteo = ReturnType<typeof useConteo>
