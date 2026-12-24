import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { encode } from 'uqr'

import type { Encuadre, Parte, Telefono } from '~/maqueta/telefono-vivo'
import { pideTarjeta } from '~/maqueta/tarjeta'
import { momento } from '~/momentos'
import { usePrefs } from '~/site/prefs'
import { direccionDeMesa } from '~/site/qr'
import { TONOS_MAQUETA } from '~/tokens'

import { useMedia } from './base'

// El teléfono de «Portal QR». Completa: el 3D vivo con el portal de verdad (HTML) acomodado sobre su pantalla. Ligera, sin
// tarjeta de video o si algo falla: el mismo teléfono de frente, dibujado con CSS, con el mismo portal adentro.

const MESA = '5'
const codigoDe = () => encode(direccionDeMesa(5, 'https://morphiqpos-master.vercel.app'), { ecc: 'M', border: 0 }).data

function useEncuadre(): Encuadre {
  const movil = useMedia('(max-width: 699px)')
  const parada = useMedia('(min-width: 700px) and (orientation: portrait)')
  const angosta = useMedia('(min-width: 1024px) and (max-width: 1279px)')
  return useMemo<Encuadre>(() => {
    if (movil) return { alto: 0, ancho: 5.4, x: 0, y: 0, corre: 0.5, solo: true }
    if (parada) return { alto: 14, x: 0.03, y: -0.1, solo: true }
    if (angosta) return { alto: 12.4, x: 0.2, y: -0.02 }
    return { alto: 11, x: 0.2, y: -0.025 }
  }, [movil, parada, angosta])
}

type Props = { negocio: string; apagado: boolean; parte: Parte; /** Cada cambio lo hace inclinarse otra vez. */ vez: number; /** Al cambiar, el teléfono da la vuelta. */ diseno: string; /** Tocar el acrílico lleva a los códigos de las mesas. */ alCodigo?: () => void; children: ReactNode }

export function TelefonoPortal(p: Props) {
  const { version } = usePrefs()
  const [sin3D, setSin3D] = useState(false)
  if (version === 'ligera' || sin3D) return <DeFrente {...p} />
  return <EnTresD {...p} alFallar={() => setSin3D(true)} />
}

function Pantalla({ apagado, children }: { apagado: boolean; children: ReactNode }) {
  return (
    <>
      <div className="pq-portal" data-apagado={apagado ? '' : undefined}>
        {children}
      </div>
      <span className="pq-reflejo" aria-hidden />
    </>
  )
}

function EnTresD({ negocio, apagado, parte, vez, diseno, alCodigo, alFallar, children }: Props & { alFallar: () => void }) {
  const { tema, paleta, movimiento } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const pantalla = useRef<HTMLDivElement>(null)
  const guia = useRef<HTMLSpanElement>(null)
  const [vivo, setVivo] = useState<Telefono | null>(null)
  const [lista, setLista] = useState(false)
  const falla = useRef(alFallar)
  const encuadre = useEncuadre()
  const v = useMemo(() => ({ noche: tema === 'dark', tono: TONOS_MAQUETA[paleta ?? 'electrico'], negocio, mesa: MESA, codigo: codigoDe() }), [tema, paleta, negocio])
  useEffect(() => {
    let sigue = true
    let mio: Telefono | null = null
    const cae = () => sigue && falla.current()
    const tarjeta = lienzo.current && pideTarjeta(lienzo.current)
    if (!tarjeta) return cae() || undefined
    Promise.all([import('~/maqueta/telefono-vivo'), document.fonts.load("300 60px 'Geist'")])
      .then(([{ montarTelefono }]) => {
        if (!sigue || !lienzo.current) return
        const centro = () => {
          const [g, l] = [guia.current!, lienzo.current!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect]
          return { x: g.left + g.width / 2 - l.left - l.width / 2, ancho: g.width }
        }
        mio = montarTelefono({ lienzo: lienzo.current, alPerder: cae, centro, alAcomodar: (m) => pantalla.current && (pantalla.current.style.transform = m) })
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
      .vestir(v)
      .then(() => sigue && setLista(true))
      .catch(() => sigue && falla.current())
    return () => {
      sigue = false
    }
  }, [vivo, v])
  useEffect(() => {
    if (vez) vivo?.ensena(parte)
  }, [vivo, parte, vez])
  const antes = useRef(diseno)
  useEffect(() => {
    if (antes.current !== diseno) vivo?.estrena()
    antes.current = diseno
  }, [vivo, diseno])
  return (
    <>
      <span ref={guia} className="pq-guia" aria-hidden />
      <canvas
        ref={lienzo}
        data-lista={lista ? '' : undefined}
        aria-hidden
        onPointerMove={(e) => {
          const c = (alCodigo && vivo?.senalado(e.clientX, e.clientY)) || null
          vivo?.levantar(c)
          e.currentTarget.style.cursor = c ? 'pointer' : ''
        }}
        onPointerLeave={() => vivo?.levantar(null)}
        onClick={(e) => {
          if (!alCodigo || !vivo?.senalado(e.clientX, e.clientY)) return
          momento('abrir')
          alCodigo()
        }}
      />
      <div ref={pantalla} className="pq-pantalla" data-lista={lista ? '' : undefined}>
        <Pantalla apagado={apagado}>{children}</Pantalla>
      </div>
    </>
  )
}

function DeFrente({ apagado, parte, alCodigo, children }: Props) {
  const c = useMemo(codigoDe, [])
  return (
    <div className="pq-frente" data-parte={parte}>
      <button type="button" className="pq-acrilico" disabled={!alCodigo} onClick={alCodigo} aria-label="Códigos de las mesas">
        <svg viewBox={`0 0 ${c.length} ${c.length}`} aria-hidden shapeRendering="crispEdges">
          <path d={c.flatMap((r, y) => r.map((si, x) => (si ? `M${x} ${y}h1v1h-1z` : ''))).join('')} />
        </svg>
        <span>Mesa {MESA}</span>
      </button>
      <div className="pq-cuerpo">
        <div className="pq-pantalla" data-lista="">
          <Pantalla apagado={apagado}>{children}</Pantalla>
        </div>
      </div>
    </div>
  )
}
