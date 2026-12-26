import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { apartaTarjeta } from '~/maqueta/tarjeta'
import { trasElPaso } from '~/site/por-llegar'
import { prefs } from '~/site/prefs'

import { ponQuieta, type Quieta } from './quieta'
import { guardaUltima, otroCuadro, ponUltima } from './ultima'

// Una pieza en 3D sobre un lienzo de la pantalla: se baja, se arma, se viste y, al salir, se devuelve. Si no estuvo
// antes, se arma cuando las dos pantallas ya se cruzaron (site/por-llegar.ts). La tarjeta de video es una para todas (maqueta/tablero.ts).

type Montada = { desmontar: () => void }
/** Lo que tarda la viva en verse entera (`[data-lista]`, en la hoja de estilos de cada pantalla). */
const SE_FUNDE = 240

/**
 * `montar`: baja el 3D y lo arma en ese lienzo; se llama una vez. `alFallar`: sin tarjeta de video, sin red o si algo sale
 * mal, y ahí va el de la versión ligera. `viste` recibe lo que tarda en vestirse y dice cuándo ya se puede ver (`lista`).
 * `como`: todo lo que decide cómo se ve; con él, al volver se enseña desde el primer cuadro como se dejó. Sólo para las que
 * llegan ya puestas: la que entra moviéndose brincaría. `quieta`: su imagen fija, para la primera vez (ui/quieta.ts).
 */
export function useViva<V extends Montada>(montar: (con: { lienzo: HTMLCanvasElement; alPerder: () => void }) => Promise<V>, alFallar: () => void, como?: () => unknown, quieta?: () => Quieta | null) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<V | null>(null)
  const [lista, setLista] = useState(false)
  const suyo = useRef({ montar, alFallar, quieta })
  const quitaFoto = useRef<(() => void) | null>(null)
  const comoVa = useRef(como)
  const vestida = useRef(false)
  useLayoutEffect(() => void (comoVa.current = como))
  useLayoutEffect(() => {
    const clave = () => comoVa.current && JSON.stringify(comoVa.current())
    let sigue = true
    let mia: V | null = null
    const { montar, alFallar, quieta } = suyo.current
    const cae = () => {
      if (sigue) alFallar()
    }
    const suLienzo = lienzo.current!
    const antes = clave()
    const puesta = !!antes && ponUltima(antes, suLienzo)
    if (puesta) setLista(true)
    // Sin tarjeta de video ni se baja: va el de la versión ligera.
    if (!apartaTarjeta()) return alFallar()
    const foto = puesta ? null : quieta?.()
    if (foto) quitaFoto.current = ponQuieta(suLienzo, foto, prefs().tema === 'dark')
    // Armarla no le quita su primer cuadro a la pantalla ni la deja a medio cruzar.
    ;(puesta ? otroCuadro() : trasElPaso())
      .then(() => (sigue ? montar({ lienzo: suLienzo, alPerder: cae }) : null))
      .then((v) => {
        if (!v) return
        // Se salió mientras se armaba.
        if (!sigue) return v.desmontar()
        mia = v
        setViva(v)
      })
      .catch(cae)
    return () => {
      sigue = false
      const queda = vestida.current && clave()
      if (queda) guardaUltima(queda, suLienzo)
      quitaFoto.current?.()
      mia?.desmontar()
    }
  }, [])
  // Ya se ve la viva encima: la foto sobra.
  useEffect(() => {
    if (!lista) return
    const reloj = window.setTimeout(() => quitaFoto.current?.(), SE_FUNDE)
    return () => clearTimeout(reloj)
  }, [lista])
  const viste = useCallback((va: Promise<unknown>) => {
    let sigue = true
    // Su primer dibujo es el que más tarda: se funde cuando ya se hizo. Si empezara antes, el fundido pasaría sin que nadie lo
    // viera y la pieza saldría de golpe.
    va.then(otroCuadro).then(otroCuadro).then(() => {
      if (!sigue) return
      vestida.current = true
      setLista(true)
    }).catch(() => sigue && suyo.current.alFallar())
    return () => {
      sigue = false
    }
  }, [])
  return { lienzo, viva, lista, viste }
}

/** Dónde está el centro de la columna que marca `guia`, contado desde el centro del lienzo, y cuánto mide. */
export function centroDe(guia: Element | null, lienzo: Element) {
  const l = lienzo.getBoundingClientRect()
  const g = guia?.getBoundingClientRect() ?? l
  return { x: g.left + g.width / 2 - l.left - l.width / 2, ancho: g.width }
}
