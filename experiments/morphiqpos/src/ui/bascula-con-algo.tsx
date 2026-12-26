import { useEffect, useRef } from 'react'

import { ETIQUETA, PANTALLA, pintaEtiqueta, pintaPantalla, type EnLaBascula } from '~/maqueta/bascula-pintada'

import { EnTresD } from './en-tres-d'
import { enLaMesa } from './quieta'

// La báscula con lo que se eligió. En la versión ligera, la misma de frente.

type Props = { es: EnLaBascula }
const carga = () => import('~/maqueta/bascula-viva').then((m) => m.montarBascula)
const quieta = enLaMesa('bascula')

export const BasculaConAlgo = ({ es }: Props) => <EnTresD carga={carga} quieta={quieta} que={es} deFrente={<DeFrente es={es} />} />

const BORDE = '#17131f'
/** Lo que se pesa, de frente. Todo se apoya en y = 0. */
function Cosa({ es: { cosa, color, dentro, lleno } }: Props) {
  if (cosa === 'nota') return <><rect x="-190" y="-226" width="380" height="222" rx="4" fill="#fffdf8" /><rect x="-94" y="-34" width="188" height="34" rx="9" fill="#d9a868" /></>
  if (cosa === 'costal') return <><path d="M-128 0Q-168 -10-166 -96Q-160 -196-104 -226Q-60 -244-42 -254L-66 -296H66L42 -254Q60 -244 104 -226Q160 -196 166 -96Q168 -10 128 0Z" fill="#efe3cb" /><rect x="-46" y="-262" width="92" height="13" rx="6" fill={color} /></>
  if (cosa === 'garrafa') return <><path d="M44 -262Q128 -262 122 -186" fill="none" stroke={color} strokeWidth="20" /><path d="M-112 0Q-126 0-126 -14V-190Q-126 -226-92 -240L-40 -272V-286H40V-272L92 -240Q126 -226 126 -190V-14Q126 0 112 0Z" fill={color} /><rect x="-47" y="-314" width="94" height="30" rx="6" fill={BORDE} /></>
  if (cosa === 'cubeta') return <><path d="M-110 0L-136 -200H136L110 0Z" fill="#f6f3ee" /><rect x="-148" y="-222" width="296" height="26" rx="9" fill={color === '#fbf5e9' ? '#4f63d8' : color} /></>
  if (cosa === 'paquete') return <><rect x="-150" y="-78" width="300" height="78" rx="26" fill={color} /><rect x="-146" y="-154" width="292" height="78" rx="26" fill={color} /><rect x="-128" y="-156" width="32" height="156" fill="#f7f3ff" /></>
  const cuantas = Math.max(1, Math.round(lleno * 9))
  return (
    <>
      {Array.from({ length: cuantas }, (_, i) => {
        const [x, y] = i < 5 ? [-128 + i * 64, -164] : i < 8 ? [-66 + (i - 5) * 66, -208] : [0, -248]
        return dentro === 'botellas' ? <path key={i} d={`M${x - 20} -120V${y - 4}Q${x - 20} ${y - 22} ${x - 8} ${y - 28}V${y - 50}H${x + 8}V${y - 28}Q${x + 20} ${y - 22} ${x + 20} ${y - 4}V-120Z`} fill={color} /> : <circle key={i} cx={x} cy={y} r="37" fill={color} stroke="rgb(0 0 0 / .12)" strokeWidth="2" />
      })}
      <rect x="-172" y="-160" width="344" height="160" rx="6" fill="#8a5a30" />
      {[-160, -106, -52].map((y) => <rect key={y} x="-172" y={y} width="344" height="48" rx="4" fill="#d9a868" />)}
    </>
  )
}
/** Un dibujo que se vuelve a pintar cuando cambia lo que dice, con la letra de la casa ya cargada. */
function Pintada({ pinta, ...en }: { pinta: (c: CanvasRenderingContext2D) => void; width: number; height: number; className: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let sigue = true
    const va = () => {
      const c = lienzo.current?.getContext('2d')
      if (sigue && c) pinta(c)
    }
    Promise.all(['300 90px Geist', '500 60px Geist'].map((l) => document.fonts.load(l))).then(va, va)
    return () => {
      sigue = false
    }
  }, [pinta])
  return <canvas ref={lienzo} {...en} />
}
function DeFrente({ es }: Props) {
  return (
    <div className="bs-frente" aria-hidden data-cosa={es.cosa}>
      <svg viewBox="-330 -330 660 560" role="presentation">
        <ellipse cx="0" cy="190" rx="322" ry="36" fill="#f6ecdd" />
        <ellipse cx="0" cy="184" rx="250" ry="17" fill="rgb(70 38 24 / .28)" />
        <Cosa es={es} />
        <rect x="-236" y="2" width="472" height="14" rx="7" fill="#c9ced6" />
        <rect x="-60" y="16" width="120" height="16" fill="#2a2530" />
        <rect x="-246" y="30" width="492" height="146" rx="32" fill="#fbfaf7" />
        <rect x="-178" y="52" width="356" height="104" rx="12" fill="#15111d" />
      </svg>
      <Pintada className="bs-pantalla" width={PANTALLA.ancho} height={PANTALLA.alto} pinta={(c) => pintaPantalla(c, es.marca.valor, es.marca.medida, es.poco ?? false)} />
      <Pintada className="bs-etiqueta" width={ETIQUETA.ancho} height={ETIQUETA.alto} pinta={(c) => pintaEtiqueta(c, es.etiqueta, es.color)} />
    </div>
  )
}
