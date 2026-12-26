import type { ReactNode } from 'react'

import type { TipoDeAparato } from '~/data/aparatos'

// CON QUÉ SE DIBUJAN LOS APARATOS (P13): el aparato, la impresora y el tubo de vidrio que los une. Los usan la mesa y la hoja de
// «Agregar». Todo va en unidades del dibujo (`--u`, partes/aparatos.css), para que crezca y se achique entero.

export type Forma = 'terminal' | 'tableta' | 'telefono' | 'tarjeta'
export const FORMA: Record<TipoDeAparato, Forma> = { terminal: 'terminal', computadora: 'terminal', tableta: 'tableta', telefono: 'telefono', tarjeta: 'tarjeta' }
/** Lo ancho del dibujo, en sus unidades. En el teléfono van más juntos, para que no salgan chicos. */
export const ANCHO = { grande: 640, chico: 460 }
const ALTO_TUBO = 84
const VUELTA = 26

/** Baja del aparato, cruza y sube a la impresora. Los cuatro pasos van en los centros de cuatro columnas iguales. */
function recorrido(ancho: number) {
  const [de, a, fondo] = [ancho / 8, (ancho * 7) / 8, 56]
  return {
    tubo: `M${de} -8V${fondo - VUELTA}a${VUELTA} ${VUELTA} 0 0 0 ${VUELTA} ${VUELTA}H${a - VUELTA}a${VUELTA} ${VUELTA} 0 0 0 ${VUELTA} -${VUELTA}V-8`,
    // Donde le pega la luz: el lado izquierdo de lo que baja y de lo que sube, y lo de arriba de lo que va acostado.
    luz: `M${de - 10} 6V${fondo - VUELTA - 2}M${de + VUELTA} ${fondo - 10}H${a - VUELTA}M${a - 10} 6V${fondo - VUELTA - 2}`,
    reflejo: `M${de + VUELTA + 4} ${fondo + 11}H${a - VUELTA - 4}`,
  }
}

const TECLAS = Array.from({ length: 12 }, (_, i) => i)
/** El aparato: siempre el mismo cuerpo. La terminal de tarjetas tiene la pantalla corta y su teclado. */
export function Equipo({ lejos, children }: { lejos?: boolean; children?: ReactNode }) {
  return (
    <span className="at-aparato" data-lejos={lejos ? '' : undefined}>
      <span className="at-pantalla">{children}</span>
      <span className="at-teclas">
        {TECLAS.map((t) => (
          <i key={t} />
        ))}
      </span>
    </span>
  )
}

/** La impresora: su papel sale de la ranura cuando `sale`. */
export function Imprime({ ancho, sale }: { ancho?: 58 | 80; sale: boolean }) {
  return (
    <>
      <span className="at-boca">
        <span className="at-papel" data-ancho={ancho} data-sale={sale ? '' : undefined}>
          <b>Prueba</b>
          <i />
          <i />
          <i />
        </span>
      </span>
      <span className="at-cuerpo" />
    </>
  )
}

/** El tubo: vidrio, su hueco, el líquido y la gota de la punta. */
export function Tubo({ ancho, hay, id = 'at-liquido' }: { ancho: number; hay: boolean; /** Uno por tubo en la página: es su degradado. */ id?: string }) {
  const { tubo: d, luz, reflejo } = recorrido(ancho)
  return (
    <svg className="at-tubo" viewBox={`0 0 ${ancho} ${ALTO_TUBO}`} data-hay={hay ? '' : undefined} aria-hidden>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2={ancho} y1="0" y2="0">
          <stop offset="0" stopColor="var(--al)" />
          <stop offset="0.5" stopColor="var(--de)" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--de), #fff 34%)" />
        </linearGradient>
      </defs>
      <path className="at-canto" d={d} />
      <path className="at-tubo-vidrio" d={d} />
      <path className="at-hueco" d={d} />
      <path className="at-corre" d={d} pathLength={100} stroke={`url(#${id})`} />
      <path className="at-corre at-corre-mal" d={d} pathLength={100} />
      <path className="at-gota" d={d} pathLength={100} />
      <path className="at-reflejo" d={reflejo} />
      <path className="at-brillo" d={luz} />
    </svg>
  )
}
