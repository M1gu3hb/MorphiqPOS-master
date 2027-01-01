import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { NEGOCIO_DE_FABRICA, type Negocio } from '~/data/negocio'
import { NEGOCIO } from '~/data/restaurante'
import type { Vestido } from '~/maqueta/escena'
import { CANTO, LETRERO, PAPEL, pintaCanto, pintaInclinado, pintaLetrero, pintaPapel } from '~/maqueta/pintado'
import { ESQUINAS, SITIOS } from '~/maqueta/sitios'
import { apartaTarjeta } from '~/maqueta/tarjeta'
import type { Lugar, Viva } from '~/maqueta/viva'
import { negocio, useNegocio } from '~/site/negocio-vivo'
import { porLlegar, trasElPaso } from '~/site/por-llegar'
import { usePrefs } from '~/site/prefs'
import { imagenMaqueta, imagenMaquetaEnBlanco, imagenSilueta, SIN_LUZ, TONOS_MAQUETA } from '~/tokens'

import { adelanta3D } from './adelanto-3d'
import { useRotulos } from './rotulos'
import { guardaUltima, otroCuadro, ponUltima } from './ultima'

// La maqueta del negocio en la pantalla. Primero se ve su imagen (una por color, de día y de noche); la viva se carga
// aparte y, cuando ya dibujó, toma su lugar sin que se note: las dos salen del mismo código. Lo que la dueña puso en «El
// negocio» se lee en el letrero, en el canto y en el papel, también sobre la imagen. En la versión ligera, sin
// tarjeta de video o si algo falla, se queda la imagen, que también se toca: `SITIOS` dice dónde está cada objeto.

type Props = {
  /** El objeto que está arriba, con lo que se dice de él. */
  levantado: { id: string; nombre: string; valor: string } | null
  /** Al que se acerca antes de entrar a su sección. */
  cerca: string | null
  /** De qué sección se regresa: empieza de cerca y se aleja. */
  regresa: string | null
  /** Lo que falta configurar. */
  sinLuz: readonly string[]
  sePuede: (id: string) => boolean
  alSenalar: (id: string | null) => void
  alTocar: (id: string) => void
}

/** ¿Se ve igual que en su imagen? Con lo de fábrica, sí; con lo de otro negocio, va la de sin letras y se le pintan. */
const deMuestra = (n: Negocio) => !n.logo && n.nombre === NEGOCIO_DE_FABRICA.nombre && n.domicilio === NEGOCIO_DE_FABRICA.domicilio

/** Las letras del negocio encima de la imagen sin letras, con la misma inclinación que en el 3D. */
function Pintadas({ v }: { v: Vestido }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = lienzo.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    pintaInclinado(c, ESQUINAS.letrero, LETRERO, (l, w, h) => pintaLetrero(l, w, h, v))
    pintaInclinado(c, ESQUINAS.canto, CANTO, (l, w, h) => pintaCanto(l, w, h, v))
    if (v.tinta) pintaInclinado(c, ESQUINAS.papel, PAPEL, (l, w) => pintaPapel(l, w, v.tinta!), 6)
  }, [v])
  return <canvas ref={lienzo} className="cf-pintadas" width={1640} height={1180} />
}

/** Lo que tarda la pantalla en entrar (ms): si hay que estrenar el 3D, hasta entonces no se le quita nada. */
const ENTRADA = 450
/** Con un poco de aire: en la imagen se toca con el dedo y el objeto no se levanta para avisar. */
const AIRE = 0.012
const dentro = ([izq, arr, der, aba]: readonly [number, number, number, number], x: number, y: number) => x > izq - AIRE && x < der + AIRE && y > arr - AIRE && y < aba + AIRE

export function Maqueta({ levantado, cerca, regresa, sinLuz, sePuede, alSenalar, alTocar }: Props) {
  const { tema, paleta, movimiento, version } = usePrefs()
  const tono = paleta ?? 'morphiq'
  const noche = tema === 'dark'
  const muestra = deMuestra(useNegocio())
  const rotulos = useRotulos()
  const v = useMemo<Vestido | null>(() => rotulos && { ...rotulos, noche, tono: TONOS_MAQUETA[tono], mesas: NEGOCIO.mesas }, [rotulos, noche, tono])
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [viva, setViva] = useState<Viva | null>(null)
  const [lista, setLista] = useState(false)
  const [lugar, setLugar] = useState<Lugar | null>(null)
  const porRegresar = useRef(regresa)
  const ligera = version === 'ligera'
  /** Al regresar se empieza de cerca y sin la imagen, salvo que la viva no pueda. */
  const [sinImagen, setSinImagen] = useState(regresa !== null && !ligera)
  /** Se ve como se dejó al entrar a esa sección, mientras llega la viva. */
  const [comoEstaba, setComoEstaba] = useState(false)
  /** Lo que se ve ya es la viva. */
  const puesta = lista && !comoEstaba
  const seFue = useRef<(v: Viva, lienzo: HTMLCanvasElement) => void>(() => {})
  const clave = (id: string) => JSON.stringify(['maqueta', negocio(), noche, tono, id, ...sinLuz])
  useLayoutEffect(() => {
    seFue.current = (v, lienzo) => {
      if (!cerca || !puesta) return
      v.asienta(cerca)
      guardaUltima(clave(cerca), lienzo)
    }
  })

  const llego = useRef(() => {})
  useLayoutEffect(() => {
    if (ligera) return
    let sigue = true
    let mia: Viva | null = null
    const soltar = () => {
      mia?.desmontar()
      mia = null
      setViva(null)
      setLista(false)
      setSinImagen(false)
      setComoEstaba(false)
    }
    // Su lugar ya está ocupado por la imagen, que es igual, o por cómo se dejó: nadie la espera. Sólo si se regresa y no hay con
    // qué ocuparlo va enseguida, y el paso le da un momento.
    const suLienzo = lienzo.current!
    const de = porRegresar.current
    const estaba = de !== null && ponUltima(clave(de), suLienzo)
    if (estaba) {
      setComoEstaba(true)
      setLista(true)
    } else if (de !== null) llego.current = porLlegar()
    // Armarla detiene la página: con su lugar ocupado, espera a que las dos pantallas acaben de cruzarse.
    const turno = estaba ? trasElPaso().then(otroCuadro) : de !== null ? Promise.resolve() : new Promise<void>((va) => setTimeout(va, ENTRADA))
    turno
      .then(() => {
        if (!sigue || !lienzo.current) return null
        if (!apartaTarjeta()) throw new Error('Sin tarjeta de video para la maqueta')
        return import('~/maqueta/viva')
      })
      .then((modulo) => {
        if (!modulo || !sigue || !lienzo.current) return
        const { montar } = modulo
        mia = montar({ lienzo: lienzo.current, alPerder: soltar })
        setViva(mia)
      })
      // Sin tarjeta de video o sin red: se queda la imagen.
      .catch(() => {
        llego.current()
        if (sigue) soltar()
      })
    return () => {
      sigue = false
      llego.current()
      if (mia) seFue.current(mia, suLienzo)
      soltar()
    }
  }, [ligera])

  // Antes de vestirla: así ya sale con lo suyo apagado.
  const apagadas = sinLuz.join()
  useEffect(() => viva?.apaga(apagadas ? apagadas.split(',') : []), [viva, apagadas])
  useEffect(() => {
    if (!viva || !v) return
    let sigue = true
    viva
      .vestir(v)
      .then(() => {
        if (!sigue) return
        if (porRegresar.current) viva.desdeCerca(porRegresar.current)
        porRegresar.current = null
        setLista(true)
        setComoEstaba(false)
        llego.current()
        adelanta3D()
      })
      .catch(() => {
        if (!sigue) return
        setLista(false)
        setSinImagen(false)
        setComoEstaba(false)
      })
    return () => {
      sigue = false
    }
  }, [viva, v])

  useEffect(() => viva?.quieta(movimiento === 'calma'), [viva, movimiento])
  const id = levantado?.id ?? null
  useEffect(() => {
    if (viva && puesta) setLugar(viva.levantar(id))
  }, [viva, puesta, id])
  useEffect(() => {
    if (viva && puesta) viva.acercar(cerca)
  }, [viva, puesta, cerca])

  const hay = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    if (viva && puesta) {
      const o = viva.senalado(e.clientX, e.clientY)
      if (o && sePuede(o)) return o
      // Al levantarse se sale de debajo del cursor: mientras siga sobre su lugar, sigue siendo ese.
      return id && dentro(SITIOS[id]!.caja, x, y) ? id : null
    }
    return Object.keys(SITIOS).find((o) => sePuede(o) && dentro(SITIOS[o]!.caja, x, y)) ?? null
  }
  const imagen = muestra ? imagenMaqueta(paleta, tema) : imagenMaquetaEnBlanco(paleta, tema)
  const rotulo = puesta ? lugar : levantado && SITIOS[levantado.id]?.rotulo
  return (
    <figure aria-hidden className="cf-escena" data-lista={lista ? '' : undefined} data-cerca={cerca ? '' : undefined} data-regresa={sinImagen ? '' : undefined} data-como-estaba={comoEstaba ? '' : undefined}>
      <img src={imagen} alt="" width={1640} height={1180} draggable={false} />
      {sinLuz.map((o) => (
        <div key={o} className="cf-sin-luz" style={{ backgroundColor: SIN_LUZ, backgroundImage: `url(${imagen})`, maskImage: `url(${imagenSilueta(o)})` }} />
      ))}
      {!muestra && v && <Pintadas v={v} />}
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
