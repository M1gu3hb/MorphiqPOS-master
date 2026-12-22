import type { ReactNode } from 'react'

import type { EstiloEstados } from '~/site/prefs'

import { cx, Ico, vars, type IconoDe } from './base'

// Estados y comparaciones sin ficha ni punto (ronda 3). Un solo componente con cinco maneras de dibujarse,
// que se eligen en el panel («Estados y avisos» → «Estilo de estados») y viven en CSS (partes/estados.css):
//
//   tipo         la palabra en su tono junto a la cifra, sin contenedor (por defecto).
//   grabado      una placa con bisel; la tinta grabada y un filete de color incrustado abajo.
//   luz          una cápsula de cristal con la luz del tono entrando por su borde.
//   canto        la palabra como en «tipo», y el filo de abajo de su tarjeta se enciende en el tono.
//   instrumento  un dial chico con su aguja: la posición dice la gravedad, no sólo el color.
//
// El estilo lo pone <html data-estados> (prefs.ts y assets/head.js, antes de pintar): cambiarlo no vuelve a
// pintar React. `estilo` lo fija para una muestra (Piezas, el panel). El estado nunca es sólo color: la
// palabra siempre está.

export type TonoEstado = 'bien' | 'alerta' | 'mal' | 'neutro'

/** Dónde queda la aguja del dial según la gravedad, en grados desde la vertical. */
const AGUJA: Record<TonoEstado, number> = { bien: -58, neutro: -18, alerta: 22, mal: 60 }

/** El dial del estilo «instrumento»: media luna con su aguja. Siempre está en el DOM; el CSS lo muestra. */
function Dial({ tono }: { tono: TonoEstado }) {
  return (
    <svg aria-hidden viewBox="0 0 20 12" className="a-estado-dial" style={vars({ '--a-e-giro': `${AGUJA[tono]}deg` })}>
      <path d="M2.5 10.5a7.5 7.5 0 0 1 15 0" className="a-estado-dial-arco" />
      <path d="M2.5 10.5a7.5 7.5 0 0 1 3.1-6.07" className="a-estado-dial-zona" data-zona="bien" />
      <path d="M14.4 4.43a7.5 7.5 0 0 1 3.1 6.07" className="a-estado-dial-zona" data-zona="mal" />
      <line x1="10" y1="10.5" x2="10" y2="4.2" className="a-estado-dial-aguja" />
    </svg>
  )
}

export function Estado({
  tono = 'neutro',
  vivo,
  icono,
  talla,
  estilo,
  className,
  children,
}: {
  tono?: TonoEstado
  /** Algo pasa ahora mismo (llaman, esperan): una señal lenta. En calma se queda quieta. */
  vivo?: boolean
  /** Un ícono con significado (reservada: calendario). Nunca de adorno. */
  icono?: IconoDe
  talla?: 'grande'
  /** Fija el estilo para una muestra; por defecto, el del panel. */
  estilo?: EstiloEstados
  className?: string
  children: ReactNode
}) {
  return (
    <span className={cx('a-estado', className)} data-tono={tono} data-talla={talla} data-estilo={estilo} data-vivo={vivo ? '' : undefined}>
      <Dial tono={tono} />
      {icono && <Ico icon={icono} size={talla === 'grande' ? 16 : 14} stroke={1.8} className="a-estado-icono" />}
      <span className="a-estado-texto">{children}</span>
    </span>
  )
}

/** La regla del estilo «instrumento»: marcas, la de en medio es «antes», y la aguja corrida según el cambio. */
function Regla({ cambio, tope }: { cambio: number; tope: number }) {
  const x = 20 + Math.max(-1, Math.min(1, cambio / tope)) * 16
  const marcas = [4, 8, 12, 16, 24, 28, 32, 36]
  return (
    <svg aria-hidden viewBox="0 0 40 14" className="a-comparacion-regla">
      {marcas.map((m) => (
        <line key={m} x1={m} x2={m} y1={8.5} y2={11} className="a-comparacion-marca" />
      ))}
      <line x1={20} x2={20} y1={5} y2={12} className="a-comparacion-antes" />
      <line x1={Math.min(20, x)} x2={Math.max(20, x)} y1={12.25} y2={12.25} className="a-comparacion-tramo" />
      <line x1={x} x2={x} y1={2} y2={12.5} className="a-comparacion-aguja" />
    </svg>
  )
}

const pct = (n: number) => `${Math.abs(n * 100).toFixed(1)}\u00a0%`
/** Sin frase, el signo dice hacia dónde fue (con el menos tipográfico). */
const conSigno = (n: number) => `${n >= 0 ? '+' : '\u2212'}${pct(n)}`

/**
 * Cuánto cambió algo contra su referencia, sin ficha ni flecha: la cifra y, si hay contra qué, la frase
 * («12.4 % más que ayer a esta hora»); sin frase, la cifra lleva su signo (+4.8 %). La dirección la dicen las
 * palabras o el signo, nunca un color ni una flecha. El tono sale de si es bueno: con `mejorBaja` bajar es
 * bueno (minutos en cocina). En «tipo» la cifra va en tinta con peso y sólo lo malo toma su tono; en
 * «instrumento» es una regla con la aguja corrida; en «grabado» y «luz», el material de su estilo. En «canto»
 * se dibuja como en «tipo»: una comparación no enciende la tarjeta.
 */
export function Comparacion({
  cambio,
  contra,
  mejorBaja,
  talla,
  estilo,
  className,
}: {
  /** Fracción: 0.124 es 12.4 % más. */
  cambio: number
  /** Contra qué, como frase: «ayer a esta hora». */
  contra?: string
  mejorBaja?: boolean
  talla?: 'grande'
  estilo?: EstiloEstados
  className?: string
}) {
  const sube = cambio >= 0
  const bueno = mejorBaja ? !sube : sube
  const tono: TonoEstado = Math.abs(cambio) < 0.0005 ? 'neutro' : bueno ? 'bien' : 'mal'
  return (
    <span className={cx('a-comparacion', className)} data-tono={tono} data-talla={talla} data-estilo={estilo}>
      <Regla cambio={cambio} tope={0.25} />
      <span className="a-comparacion-texto">
        <span className="a-comparacion-cifra">{contra ? pct(cambio) : conSigno(cambio)}</span>
        {contra && (
          <span className="a-comparacion-contra">
            {' '}
            {sube ? 'más' : 'menos'} que {contra}
          </span>
        )}
      </span>
    </span>
  )
}
