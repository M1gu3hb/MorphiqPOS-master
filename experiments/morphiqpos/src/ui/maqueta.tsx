import { useEffect, useRef, useState } from 'react'

import { NEGOCIO } from '~/data/restaurante'
import type { Vestido } from '~/maqueta/escena'
import { SITIOS } from '~/maqueta/sitios'
import { pideTarjeta } from '~/maqueta/tarjeta'
import type { Lugar, Viva } from '~/maqueta/viva'
import { imagenMaqueta, TONOS_MAQUETA } from '~/tokens'
import { usePrefs } from '~/site/prefs'

import { ARCHIVOS_LOGO, hayLogo } from './logo'

// La maqueta del negocio en la pantalla. Primero se ve su imagen (una por color, de día y de noche); la viva se carga
// aparte y, cuando ya dibujó, toma su lugar sin que se note: las dos salen del mismo código. En la versión ligera, sin
// tarjeta de video o si algo falla, se queda la imagen, que también se toca: `SITIOS` dice dónde está cada objeto.

type Props = {
  /** El objeto que está arriba, con lo que se dice de él. */
  levantado: { id: string; nombre: string; valor: string } | null
  /** Al que se acerca antes de entrar a su sección. */
  cerca: string | null
  /** De qué sección se regresa: empieza de cerca y se aleja. */
  regresa: string | null
  sePuede: (id: string) => boolean
  alSenalar: (id: string | null) => void
  alTocar: (id: string) => void
}

const trae = async (archivo: string) => {
  if (!hayLogo(archivo)) return null
  const img = new Image()
  img.src = ARCHIVOS_LOGO.carpeta + archivo
  await img.decode()
  return img
}

/** Lo del negocio que se ve en la maqueta. El letrero es oscuro: va el logo de letras claras. */
async function vestido(tono: keyof typeof TONOS_MAQUETA, noche: boolean): Promise<Vestido> {
  const [logo, tinta] = await Promise.all([trae(ARCHIVOS_LOGO.ui('full', 'oscura')), trae(ARCHIVOS_LOGO.ticket('icon')), document.fonts.load('500 40px Geist'), document.fonts.load('300 40px Geist')])
  return { noche, tono: TONOS_MAQUETA[tono], nombre: NEGOCIO.nombre, direccion: `${NEGOCIO.direccion}, ${NEGOCIO.sucursal}`, mesas: NEGOCIO.mesas, logo, soloLogo: logo !== null, tinta }
}

/** Lo que tarda la pantalla en entrar (ms): hasta entonces no se le quita nada. */
const ENTRADA = 450
/** Con un poco de aire: en la imagen se toca con el dedo y el objeto no se levanta para avisar. */
const AIRE = 0.012
const dentro = ([izq, arr, der, aba]: readonly [number, number, number, number], x: number, y: number) => x > izq - AIRE && x < der + AIRE && y > arr - AIRE && y < aba + AIRE

export function Maqueta({ levantado, cerca, regresa, sePuede, alSenalar, alTocar }: Props) {
  const { tema, paleta, movimiento, version } = usePrefs()
  const tono = paleta ?? 'morphiq'
  const noche = tema === 'dark'
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<Viva | null>(null)
  const [lista, setLista] = useState(false)
  const [lugar, setLugar] = useState<Lugar | null>(null)
  const porRegresar = useRef(regresa)
  const ligera = version === 'ligera'
  /** Al regresar se empieza de cerca y sin la imagen, salvo que la viva no pueda. */
  const [sinImagen, setSinImagen] = useState(regresa !== null && !ligera)

  useEffect(() => {
    if (ligera) return
    let sigue = true
    let tarjeta: WebGL2RenderingContext | null = null
    let mia: Viva | null = null
    const soltar = () => {
      if (mia) mia.desmontar()
      // Se salió antes de que llegara el 3D: la tarjeta ya pedida se devuelve.
      else tarjeta?.getExtension('WEBGL_lose_context')?.loseContext()
      tarjeta = null
      mia = null
      setViva(null)
      setLista(false)
      setSinImagen(false)
    }
    // De regreso va enseguida (se empieza de cerca); si no, cuando la pantalla ya terminó de entrar.
    const turno = new Promise<void>((va) => (porRegresar.current ? va() : setTimeout(va, ENTRADA)))
    turno
      .then(() => {
        if (!sigue || !lienzo.current) return null
        tarjeta = pideTarjeta(lienzo.current)
        if (!tarjeta) throw new Error('Sin tarjeta de video para la maqueta')
        return import('~/maqueta/viva')
      })
      .then((modulo) => {
        if (!modulo || !sigue || !lienzo.current) return
        const { montar } = modulo
        mia = montar({ lienzo: lienzo.current, alPerder: soltar })
        setViva(mia)
      })
      // Sin tarjeta de video o sin red: se queda la imagen.
      .catch(() => sigue && setSinImagen(false))
    return () => {
      sigue = false
      soltar()
    }
  }, [ligera])

  useEffect(() => {
    if (!viva) return
    let sigue = true
    vestido(tono, noche)
      .then((v) => (sigue ? viva.vestir(v) : undefined))
      .then(() => {
        if (!sigue) return
        if (porRegresar.current) viva.desdeCerca(porRegresar.current)
        porRegresar.current = null
        setLista(true)
      })
      .catch(() => sigue && setSinImagen(false))
    return () => {
      sigue = false
    }
  }, [viva, tono, noche])

  useEffect(() => viva?.quieta(movimiento === 'calma'), [viva, movimiento])
  const id = levantado?.id ?? null
  useEffect(() => {
    if (viva && lista) setLugar(viva.levantar(id))
  }, [viva, lista, id])
  useEffect(() => {
    if (viva && lista) viva.acercar(cerca)
  }, [viva, lista, cerca])

  const hay = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    if (viva && lista) {
      const o = viva.senalado(e.clientX, e.clientY)
      if (o && sePuede(o)) return o
      // Al levantarse se sale de debajo del cursor: mientras siga sobre su lugar, sigue siendo ese.
      return id && dentro(SITIOS[id]!.caja, x, y) ? id : null
    }
    return Object.keys(SITIOS).find((o) => sePuede(o) && dentro(SITIOS[o]!.caja, x, y)) ?? null
  }
  const rotulo = lista ? lugar : levantado && SITIOS[levantado.id]?.rotulo
  return (
    <figure aria-hidden className="cf-escena" data-lista={lista ? '' : undefined} data-cerca={cerca ? '' : undefined} data-regresa={sinImagen ? '' : undefined}>
      <img src={imagenMaqueta(paleta, tema)} alt="" width={1640} height={1180} draggable={false} />
      {/* Al desmontar la viva, su lienzo ya no sirve para otra: cada versión estrena el suyo. */}
      <canvas
        key={version}
        ref={lienzo}
        data-toca={levantado ? '' : undefined}
        onPointerMove={(e) => e.pointerType === 'mouse' && alSenalar(hay(e))}
        onPointerLeave={() => alSenalar(null)}
        onClick={(e) => {
          const o = hay(e)
          if (o) alTocar(o)
        }}
      />
      {levantado && rotulo && !cerca && (
        <figcaption key={levantado.id} style={{ left: `${rotulo.x * 100}%`, top: `${rotulo.y * 100}%` }} aria-hidden>
          <b>{levantado.nombre}</b>
          <span>{levantado.valor}</span>
        </figcaption>
      )}
    </figure>
  )
}
