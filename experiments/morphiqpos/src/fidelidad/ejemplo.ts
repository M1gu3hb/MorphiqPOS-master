import { enDinero } from '~/data/restaurante'

import { miles } from './cara/palabras'
import { consumoPara, cuestaAlNegocio, premiosDe } from './datos/programa'
import type { Centavos, Movimiento, Programa } from './datos/tipos'
import { elPremio, unPremio } from './textos'

// LAS REGLAS, DICHAS EN PESOS: lo que gana el cliente y lo que le cuesta al negocio, con su cuenta de siempre.

const SIN_CUENTAS: Centavos = 45_000
/** Más de esto de cada $100 y conviene pensarlo dos veces. */
const MUCHO: Centavos = 1_000

/** Lo que deja una cuenta, en promedio y cerrado a $10. */
export function cuentaDeSiempre(movimientos: readonly Pick<Movimiento, 'que' | 'consumo'>[]): Centavos {
  const con = movimientos.flatMap((m) => ((m.que === 'visita' || m.que === 'puntos') && m.consumo ? [m.consumo] : []))
  return con.length ? Math.round(con.reduce((s, x) => s + x, 0) / con.length / 1_000) * 1_000 : SIN_CUENTAS
}

export type Ejemplo = Readonly<{ grande: string; gana: string; cuesta: string; mucho: boolean }>
export function ejemplo(p: Programa, cuenta: Centavos): Ejemplo {
  const premios = premiosDe(p)
  const [primero, ultimo] = [premios[0], premios.at(-1)!]
  const { porCien } = cuestaAlNegocio(p, cuenta)
  const sinCosto = premios.find((x) => x.costo === 0)
  const cien = `de cada $100 que te consumen`
  const regala = enDinero(porCien / 100)
  const cuesta = sinCosto
    ? `Escribe cuánto te cuesta ${elPremio(sinCosto)} y te digo cuánto regalas.`
    : p.como === 'puntos'
      ? `De${cien.slice(2)}, regalas hasta ${regala}.`
      : `Con cuentas de ${enDinero(Math.max(cuenta, p.visitas.minimo) / 100)}, ${cien} regalas ${regala}.`
  const mucho = porCien > MUCHO
  if (p.como === 'puntos') {
    const { porCada, da } = p.puntos
    return { grande: `Con ${enDinero(porCada / 100)} junta ${miles(da)} ${da === 1 ? 'punto' : 'puntos'}. ${mayus(unPremio(primero))} cuesta ${miles(primero.en)}.`, gana: `Lo gana al consumir ${enDinero(consumoPara(p, primero, cuenta) / 100)}.`, cuesta, mucho }
  }
  const medios = premios.slice(0, -1)
  const gana = medios.length ? `Y en la visita ${enLista(medios.map((x, i) => `${i ? 'en la ' : ''}${x.en}, ${unPremio(x)}`))}.` : p.visitas.minimo ? `Cuenta la visita desde ${enDinero(p.visitas.minimo / 100)}.` : 'Cada cuenta pagada es una visita.'
  return { grande: `Con ${p.visitas.cuantas} visitas gana ${unPremio(ultimo)}.`, gana, cuesta, mucho }
}
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const enLista = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join('; ')} y ${xs.at(-1)}`)
