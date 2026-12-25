import { useEffect, useMemo, useRef, useState } from 'react'

import type { Vestido } from '~/maqueta/escena'
import { LETRERO, pintaInclinado, pintaLetrero } from '~/maqueta/pintado'
import { ESQUINAS, SITIOS } from '~/maqueta/sitios'
import { pideTarjeta } from '~/maqueta/tarjeta'
import type { Viva } from '~/maqueta/viva'
import { usePrefs } from '~/site/prefs'
import { imagenMaquetaEnBlanco, TONOS_MAQUETA } from '~/tokens'

// El restaurante de la portada (P01), vacío: cada cosa cae en su lugar cuando se contesta su paso. Sin tarjeta de video o en la
// versión ligera va su imagen, apagada, y lo que ya está se enciende.

/** El nombre sobre la imagen, con la misma inclinación que en el 3D. */
function Letras({ v }: { v: Vestido }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let sigue = true
    const pinta = () => {
      const c = lienzo.current?.getContext('2d')
      if (!sigue || !c) return
      c.clearRect(0, 0, c.canvas.width, c.canvas.height)
      pintaInclinado(c, ESQUINAS.letrero, LETRERO, (l, w, h) => pintaLetrero(l, w, h, v))
    }
    document.fonts.load("500 60px 'Geist'").then(pinta, pinta)
    return () => {
      sigue = false
    }
  }, [v])
  return <canvas ref={lienzo} className="pa-letras" width={1640} height={1180} />
}

/** Cuánto se espera al que escribe antes de volver a armar el mostrador con sus mesas. */
const SE_ASIENTA = 350

export function MaquetaDelArranque({ nombre, mesas, faltan, arriba }: { nombre: string; mesas: number; faltan: readonly string[]; /** Lo que se levanta: por dónde va la práctica. */ arriba: string | null }) {
  const { tema, paleta, movimiento, version } = usePrefs()
  const noche = tema === 'dark'
  const tono = TONOS_MAQUETA[paleta ?? 'morphiq']
  const ligera = version === 'ligera'
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<Viva | null>(null)
  const [lista, setLista] = useState(false)
  const [asentadas, setAsentadas] = useState(mesas)
  useEffect(() => {
    const t = setTimeout(() => setAsentadas(mesas), SE_ASIENTA)
    return () => clearTimeout(t)
  }, [mesas])
  const v = useMemo<Vestido>(() => ({ nombre: nombre.trim(), direccion: '', logo: null, tinta: null, soloLogo: false, noche, tono, mesas: asentadas }), [nombre, noche, tono, asentadas])
  const ahora = useRef({ v, faltan })
  ahora.current = { v, faltan }

  useEffect(() => {
    if (ligera) return
    let sigue = true
    let mia: Viva | null = null
    let tarjeta: WebGL2RenderingContext | null = null
    const suelta = () => {
      if (mia) mia.desmontar()
      else tarjeta?.getExtension('WEBGL_lose_context')?.loseContext()
      mia = tarjeta = null
      setViva(null)
      setLista(false)
    }
    tarjeta = lienzo.current && pideTarjeta(lienzo.current)
    if (!tarjeta) return
    Promise.all([import('~/maqueta/viva'), document.fonts.load("500 60px 'Geist'")])
      .then(([{ montar }]) => {
        if (!sigue || !lienzo.current) return
        mia = montar({ lienzo: lienzo.current, alPerder: suelta })
        mia.faltan(ahora.current.faltan)
        setViva(mia)
      })
      // Sin red o sin tarjeta: se queda la imagen.
      .catch(suelta)
    return () => {
      sigue = false
      suelta()
    }
  }, [ligera])

  useEffect(() => viva?.quieta(movimiento === 'calma'), [viva, movimiento])
  useEffect(() => {
    if (!viva) return
    let sigue = true
    viva
      .vestir(ahora.current.v)
      .then(() => {
        if (!sigue) return
        viva.rotula(ahora.current.v)
        setLista(true)
      })
      .catch(() => sigue && setLista(false))
    return () => {
      sigue = false
    }
  }, [viva, noche, tono, asentadas])
  useEffect(() => viva?.rotula(v), [viva, v])
  const cuales = faltan.join()
  useEffect(() => viva?.faltan(ahora.current.faltan), [viva, cuales])
  useEffect(() => {
    if (viva && lista) viva.levantar(arriba)
  }, [viva, lista, arriba])

  const imagen = imagenMaquetaEnBlanco(paleta, tema)
  return (
    <figure aria-hidden className="pa-escena" data-lista={lista ? '' : undefined}>
      <div className="pa-imagen">
        <img src={imagen} alt="" width={1640} height={1180} draggable={false} />
        {Object.entries(SITIOS).map(([id, { caja: [izq, arr, der, aba] }]) => (
          <img key={id} src={imagen} alt="" width={1640} height={1180} draggable={false} data-falta={faltan.includes(id) ? '' : undefined} style={{ clipPath: `inset(${arr * 100}% ${(1 - der) * 100}% ${(1 - aba) * 100}% ${izq * 100}% round 12px)` }} />
        ))}
        {!faltan.includes('negocio') && <Letras v={v} />}
      </div>
      <canvas key={version} ref={lienzo} />
    </figure>
  )
}
