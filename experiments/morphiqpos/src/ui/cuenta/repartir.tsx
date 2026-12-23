import { useState } from 'react'

import { importeDe, platillo, precioDe, type Linea } from '~/data/menu'
import { mxn } from '~/data/restaurante'

import { cx, teclasRadio } from '../base'
import { Boton } from '../controles'
import { Hoja } from '../hoja'

// «Cada quien lo suyo»: dividir la cuenta por platillo. Se toca una persona y luego lo que pidió; lo que nadie toma
// (lo que se compartió, y las rondas anteriores sin detalle) se reparte parejo entre todos.

/** De quién es cada pieza: la clave de la pieza → la persona (desde 0). Lo que no está, es de todos. */
export type Reparto = Readonly<Record<string, number>>
type Unidad = { clave: string; nombre: string; importe: number }

const centavos = (n: number) => Math.round(n * 100) / 100

/** Cada pieza que se cobra, una por una: «3 × tacos» son tres. Las cortesías no entran (no cuestan). */
export function unidadesDe(lineas: readonly Linea[]): Unidad[] {
  return lineas.flatMap((l) => {
    if (!importeDe(l)) return []
    const p = platillo(l.platillo)
    return Array.from({ length: l.cantidad }, (_, k) => ({ clave: `${l.id}#${k}`, nombre: p.nombre, importe: precioDe(p, l.opciones) }))
  })
}

/** Lo que consume cada persona, antes de descuentos y propina: lo suyo más su parte pareja de lo que es de todos. */
export function consumoPorPersona(lineas: readonly Linea[], previo: number, reparto: Reparto, personas: number) {
  const suyo = Array.from({ length: personas }, () => 0)
  let comun = previo
  for (const u of unidadesDe(lineas)) {
    const de = reparto[u.clave]
    if (de !== undefined && de < personas) suyo[de] += u.importe
    else comun += u.importe
  }
  return suyo.map((x) => centavos(x + comun / personas))
}

/** Reparte `total` según lo que pesa cada quien; los centavos que sobren se los lleva la última persona que debe algo. Nadie paga en negativo. */
export function repartirSegun(total: number, pesos: readonly number[]) {
  const suma = pesos.reduce((t, p) => t + p, 0)
  const ultima = pesos.reduce((u, p, i) => (p > 0 ? i : u), pesos.length - 1)
  let queda = total
  return pesos.map((p, i) => {
    const suya = i === ultima ? queda : Math.min(queda, centavos(suma > 0 ? (total * p) / suma : total / pesos.length))
    queda = centavos(queda - suya)
    return suya
  })
}

export function HojaRepartir({
  abierta,
  alCerrar,
  lineas,
  previo,
  personas,
  reparto,
  alRepartir,
  paga,
}: {
  abierta: boolean
  alCerrar: () => void
  lineas: readonly Linea[]
  previo: number
  personas: number
  reparto: Reparto
  alRepartir: (r: Reparto) => void
  /** Lo que paga cada quien, con su parte del descuento y de la propina (lo de la tarjeta de Cobrar). Sin esto, el consumo. */
  paga?: readonly number[]
}) {
  const [quien, setQuien] = useState(0)
  const yo = Math.min(quien, personas - 1)
  const unidades = unidadesDe(lineas)
  const consumos = paga?.length === personas ? paga : consumoPorPersona(lineas, previo, reparto, personas)
  // Una fila con todas las personas (hasta 4); de 5 en adelante, dos filas parejas.
  const columnas = personas <= 4 ? personas : Math.ceil(personas / 2)
  const comun = centavos(previo + unidades.reduce((t, u) => t + (reparto[u.clave] === undefined || reparto[u.clave] >= personas ? u.importe : 0), 0))
  const tocar = (u: Unidad) => {
    const { [u.clave]: de, ...resto } = reparto
    alRepartir(de === yo ? resto : { ...resto, [u.clave]: yo })
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Cada quien lo suyo"
      nota="Toca una persona y luego lo que pidió. Lo que nadie tome se reparte parejo."
      pie={
        <>
          <p className="a-etiqueta mr-auto min-w-0 text-pretty tabular-nums" role="status">
            {comun > 0 ? `${mxn(comun)} entre todos · ${mxn(centavos(comun / personas))} a cada quien` : 'Todo tiene dueño.'}
          </p>
          <Boton onClick={alCerrar}>Listo</Boton>
        </>
      }
    >
      <div className="grid gap-5">
        <div role="radiogroup" aria-label="Persona que recibe lo que se toque" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }}>
          {consumos.map((c, i) => (
            <button key={i} type="button" role="radio" aria-checked={i === yo} tabIndex={i === yo ? 0 : -1} onKeyDown={teclasRadio} onClick={() => setQuien(i)} className={cx('a-pestana', i !== yo && 'a-hundido')}>
              Persona {i + 1}
              <span key={c} className={cx('a-brinca inline-block font-normal tabular-nums', i === yo ? 'opacity-80' : 'text-suave')}>
                {mxn(c)}
              </span>
            </button>
          ))}
        </div>
        <ul className="grid grid-cols-1 gap-1.5">
          {previo > 0 && (
            <li className="a-unidad" data-de="todos">
              <span className="min-w-0 flex-1 truncate">Rondas anteriores</span>
              <span className="tabular-nums">{mxn(previo)}</span>
              <span className="a-unidad-de">entre todos</span>
            </li>
          )}
          {unidades.map((u) => {
            const de = reparto[u.clave] !== undefined && reparto[u.clave] < personas ? reparto[u.clave] : undefined
            return (
              <li key={u.clave}>
                <button type="button" className="a-unidad w-full text-left" data-de={de === undefined ? 'todos' : de === yo ? 'mia' : 'otra'} aria-pressed={de === yo} aria-label={`${u.nombre}, ${mxn(u.importe)}: ${de === undefined ? 'entre todos' : `de la persona ${de + 1}`}`} onClick={() => tocar(u)}>
                  <span className="line-clamp-2 min-w-0 flex-1 leading-snug">{u.nombre}</span>
                  <span className="tabular-nums">{mxn(u.importe)}</span>
                  <span key={de ?? 'todos'} className="a-unidad-de a-cambia">
                    {de === undefined ? 'entre todos' : `Persona ${de + 1}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Hoja>
  )
}
