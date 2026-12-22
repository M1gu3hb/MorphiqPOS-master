import { DENOMINACIONES, nombreDe, type Denominacion } from '~/data/caja'
import { mxn } from '~/data/restaurante'
import { Cifra } from '~/ui/cifra'

import { Escena, Leyenda, type EscenaProps } from './escena'
import { Disco } from './palomita'

// Efectivo: los billetes recibidos caen y se apilan, el cambio se cuenta con la cifra y sus billetes y monedas
// salen de la pila, y al final todo se pliega en la palomita.

/** Matiz de cada billete (como los de verdad: el de 20 azul, el de 50 magenta, el de 100 rojo…). */
const MATIZ: Record<number, number> = { 1000: 285, 500: 28, 200: 140, 100: 8, 50: 330, 20: 212 }

/** Las piezas que forman `monto`, de la mayor a la menor. */
export function desglose(monto: number, soloBilletes = false, tope = 4): Denominacion[] {
  let resto = Math.round(monto * 100) / 100
  const piezas: Denominacion[] = []
  for (const d of DENOMINACIONES) {
    if (soloBilletes && d.tipo !== 'billete') continue
    while (resto >= d.valor - 1e-9 && piezas.length < 24) {
      piezas.push(d)
      resto = Math.round((resto - d.valor) * 100) / 100
    }
  }
  return piezas.slice(0, tope)
}

const tono = (d: Denominacion) => (d.tipo === 'billete' ? (MATIZ[d.valor] ?? 200) : 44)
const css = (v: Record<string, string | number>) => v as React.CSSProperties

export function EscenaEfectivo({ fase, discoRef, recibido, cambio, contar }: EscenaProps & { recibido: number; cambio: number; contar: boolean }) {
  // La pila: el billete mayor arriba (cae al último).
  const pila = desglose(recibido, true).reverse()
  const piezas = desglose(cambio)
  const hayCambio = cambio > 0.004
  const texto = fase === 'cambio' ? 'Cambio' : fase === 'pliega' || fase === 'listo' || fase === 'sale' ? 'Cobrado' : `Recibido ${mxn(recibido)}`
  return (
    <Escena metodo="efectivo" fase={fase}>
      <div className="a-cobro-foco">
        <div className="a-cobro-pila">
          {pila.map((d, i) => (
            <span key={i} className="a-cobro-billete" style={css({ '--i': i, '--h': tono(d) })}>
              <b>{nombreDe(d)}</b>
              <i />
            </span>
          ))}
        </div>
        <Disco ref={discoRef} />
      </div>
      <Leyenda texto={texto} />
      {hayCambio && (
        <div className="a-cobro-cambio">
          <div className="a-cobro-piezas">
            {piezas.map((d, k) => (
              <span key={k} className="a-cobro-pieza" data-tipo={d.tipo} style={css({ '--k': k, '--h': tono(d), '--dx': `${-(k - (piezas.length - 1) / 2) * 66}px` })}>
                {nombreDe(d)}
              </span>
            ))}
          </div>
          <div className="a-cobro-cifra">{contar && <Cifra valor={cambio} decimales={2} prefijo="$" lectura={mxn(cambio)} className="text-[2.25rem]" />}</div>
        </div>
      )}
    </Escena>
  )
}
