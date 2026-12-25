import { useEffect, useRef, useState, type ReactNode } from 'react'

import { PANTALLAS, type Puesto3D } from '~/maqueta/aparatos'
import type { Aparatos3D, Encuadre, Prueba } from '~/maqueta/aparatos-vivos'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { usePrefs } from '~/site/prefs'
import { TONOS_MAQUETA } from '~/tokens'

// Los aparatos del restaurante en 3D, para «Aparatos» y «Apariencia». Si no hay tarjeta de video avisa (`alFallar`) y quien lo
// usa los dibuja de frente.

type Props = {
  /** Estable entre dibujos: si cambia, se arma todo otra vez. */
  lista: readonly Puesto3D[]
  encuadre: Encuadre
  elegido?: string | null
  prueba?: Prueba | null
  alElegir?: (id: string) => void
  /** La pantalla de verdad de cada aparato, por su id. */
  pantallas?: Readonly<Record<string, ReactNode>>
  /** Cambia cuando hay que volver a pintar las pantallas pintadas. */
  pintadas?: string
  alFallar: () => void
}

export function AparatosEn3D({ lista, encuadre, elegido = null, prueba = null, alElegir, pantallas = {}, pintadas = '', alFallar }: Props) {
  const { tema, paleta, movimiento } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const guia = useRef<HTMLSpanElement>(null)
  const cajas = useRef(new Map<string, HTMLDivElement>())
  const [vivo, setVivo] = useState<Aparatos3D | null>(null)
  const [lista3D, setLista3D] = useState(false)
  const falla = useRef(alFallar)
  const conPantalla = useRef(lista.filter((p) => p.id in pantallas).map(({ id, tipo }) => ({ id, tipo })))
  useEffect(() => {
    let sigue = true
    let mio: Aparatos3D | null = null
    const cae = () => sigue && falla.current()
    const tarjeta = lienzo.current && pideTarjeta(lienzo.current)
    if (!tarjeta) return cae() || undefined
    Promise.all([import('~/maqueta/aparatos-vivos'), document.fonts.load("500 60px 'Geist'")])
      .then(([{ montarAparatos }]) => {
        if (!sigue || !lienzo.current) return
        const centro = () => {
          const [g, l] = [guia.current!, lienzo.current!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect]
          return { x: g.left + g.width / 2 - l.left - l.width / 2, ancho: g.width }
        }
        const alAcomodar = (id: string, m: string) => {
          const caja = cajas.current.get(id)
          if (caja) caja.style.transform = m
        }
        mio = montarAparatos({ lienzo: lienzo.current, alPerder: cae, centro, alAcomodar, conPantalla: conPantalla.current })
        setVivo(mio)
      })
      .catch(cae)
    return () => {
      sigue = false
      if (mio) mio.desmontar()
      else tarjeta.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [])
  useEffect(() => vivo?.quieta(movimiento === 'calma'), [vivo, movimiento])
  useEffect(() => vivo?.encuadrar(encuadre), [vivo, encuadre])
  useEffect(() => {
    if (!vivo) return
    let sigue = true
    vivo
      .vestir({ noche: tema === 'dark', tono: TONOS_MAQUETA[paleta ?? 'electrico'], lista })
      .then(() => sigue && setLista3D(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [vivo, tema, paleta, lista])
  useEffect(() => {
    for (const p of lista) if (p.pinta) vivo?.repinta(p.id, p.pinta)
  }, [vivo, pintadas])
  useEffect(() => vivo?.elige(elegido), [vivo, elegido, lista3D])
  useEffect(() => vivo?.prueba(prueba), [vivo, prueba])
  return (
    <>
      <span ref={guia} className="pq-guia" aria-hidden />
      <canvas
        ref={lienzo}
        data-lista={lista3D ? '' : undefined}
        aria-hidden
        onPointerMove={(e) => {
          if (!alElegir) return
          const id = vivo?.senalado(e.clientX, e.clientY)
          e.currentTarget.style.cursor = id && id !== elegido ? 'pointer' : ''
        }}
        onClick={(e) => {
          const id = vivo?.senalado(e.clientX, e.clientY)
          if (id && id !== elegido) alElegir?.(id)
        }}
      />
      {conPantalla.current.map(({ id, tipo }) => (
        <div
          key={id}
          ref={(e) => void (e ? cajas.current.set(id, e) : cajas.current.delete(id))}
          className="pq-pantalla ap-pantalla"
          data-tipo={tipo}
          data-lista={lista3D ? '' : undefined}
          style={{ width: PANTALLAS[tipo].px[0], height: PANTALLAS[tipo].px[1] }}
        >
          {pantallas[id]}
        </div>
      ))}
    </>
  )
}
