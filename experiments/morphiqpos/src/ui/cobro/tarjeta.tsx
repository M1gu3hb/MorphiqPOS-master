import { mallaCss } from '~/fondo/malla'
import { usePrefs } from '~/site/prefs'
import { PALETAS } from '~/tokens'

import { Escena, Leyenda, type EscenaProps } from './escena'
import { Disco } from './palomita'

// Tarjeta: la terminal recibe el monto, el plástico se desliza hasta ella, las ondas NFC laten mientras el banco
// contesta y la terminal se pliega en un disco con la palomita. La escena sigue a la terminal (`vuelta`,
// site/terminal.ts): no avanza por reloj, avanza cuando ella contesta.

/** Tres arcos de contactless (centro arriba, abren hacia abajo, hacia la tarjeta). */
const ARCOS = [
  'M18.86 8.13A8 8 0 0 0 29.14 8.13',
  'M14.36 13.49A15 15 0 0 0 33.64 13.49',
  'M9.86 18.85A22 22 0 0 0 38.14 18.85',
] as const

const TEXTOS: Partial<Record<EscenaProps['fase'], string>> = {
  entra: 'Acerca la tarjeta…',
  espera: 'Autorizando con el banco…',
  pliega: 'Pago aprobado',
  listo: 'Pago aprobado',
  sale: 'Pago aprobado',
}

export function EscenaTarjeta({ fase, discoRef, vuelta, texto }: EscenaProps & { vuelta?: string; texto?: string }) {
  const { tema } = usePrefs()
  return (
    <Escena metodo="tarjeta" fase={fase} vuelta={vuelta}>
      <div className="a-cobro-foco">
        <Disco ref={discoRef} forma="terminal">
          <span className="a-cobro-pantalla">
            <svg viewBox="0 0 48 30" fill="none">
              <circle cx="24" cy="2.4" r="1.7" className="a-cobro-origen" />
              {ARCOS.map((d, i) => (
                <path key={i} d={d} pathLength={1} className="a-cobro-onda" style={{ '--n': i } as React.CSSProperties} />
              ))}
            </svg>
          </span>
          <span className="a-cobro-teclas" />
        </Disco>
        <div className="a-cobro-plastico" style={{ background: mallaCss(PALETAS.brasa[tema]) }}>
          <span className="a-plastico-chip" />
        </div>
      </div>
      <Leyenda texto={(fase === 'entra' || fase === 'espera' ? texto : undefined) ?? TEXTOS[fase] ?? 'Acerca la tarjeta…'} />
    </Escena>
  )
}
