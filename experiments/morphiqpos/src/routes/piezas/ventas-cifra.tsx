import { useRef, type ReactNode } from 'react'

import { cuentaDe, enPorciento, pesos } from '~/data/cuenta-de-cien'
import { useEnLinea } from '~/site/idavuelta'
import type { Iva } from '~/site/ventas'
import { cx, vars } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Deslizador } from '~/ui/entradas'
import { Selector } from '~/ui/menus'
import { Suelta } from '~/ui/tarjeta'
import { Tecleada } from '~/ui/tecleada'

import { Enlazado } from './cajas-cifra'
import { cambioDeIva, lasAbiertas, type Estado } from './ventas-estado'

// LA RESPUESTA ENORME de cada parte: cuánto sale de propina, hasta dónde se descuenta sin PIN, quién cobra y si hay IVA.
// Debajo, lo que la cambia y lo que se dijo de ese cambio.

/** `letras`: la respuesta es una palabra; de cuántas letras es la más larga que puede salir ahí. */
type Dice = { antes: string; grande: ReactNode; letras?: number; lee: string; pie?: ReactNode }
const palabra = (antes: string, dice: string, pie?: ReactNode, letras = dice.length): Dice => ({ antes, grande: dice, letras, lee: `${antes} ${dice.toLowerCase()}`, pie })
const porCiento = (antes: string, v: string, pie: ReactNode): Dice => ({ antes, grande: <Tecleada texto={v} prefijo="" sufijo="%" className="ac-cifra" />, lee: `${antes} ${v} por ciento`, pie })

/** Con más de éstas ya no caben a un toque: van en un menú. */
const A_UN_TOQUE = 4
const NINGUNA = 'ninguna'
function dePropina({ vistos: { propina }, al }: Estado): Dice {
  if (!propina.activa) return palabra('La propina está', 'Apagada', <Boton onClick={al.encenderPropina}>Encenderla</Boton>)
  // La que ya no se ofrece no sale puesta.
  const puesta = propina.puesta !== null && propina.sugeridas.includes(propina.puesta) ? propina.puesta : null
  const de = {
    etiqueta: 'La propina que sale puesta',
    opciones: [{ value: NINGUNA, label: 'Ninguna' }, ...propina.sugeridas.map((p) => ({ value: String(p), label: `${p} %` }))],
    valor: puesta === null ? NINGUNA : String(puesta),
    alCambiar: (v: string) => al.propina(v === NINGUNA ? null : Number(v)),
  }
  const pie = propina.sugeridas.length > A_UN_TOQUE ? <Selector {...de} /> : <Segmentado {...de} />
  return puesta === null ? palabra('Al cobrar no sale propina', 'Ninguna', pie) : porCiento('Al cobrar, la propina sale en', String(puesta), pie)
}

/** Todo lo que dura un gesto es un solo cambio: se deshace completo. */
function Tope({ valor, quien, al }: { valor: number; quien: string; al: Estado['al'] }) {
  const sigue = useRef(false)
  const empieza = () => {
    sigue.current = false
  }
  return (
    <div className="cj-desliza" onPointerDownCapture={empieza} onFocus={empieza}>
      <Deslizador
        valor={valor}
        alCambiar={(v) => {
          al.tope(v, sigue.current)
          sigue.current = true
        }}
        min={0}
        max={50}
        paso={5}
        etiqueta={`Hasta cuánto descuenta ${quien} sin PIN`}
        texto={`${valor} por ciento`}
      />
    </div>
  )
}
function deDescuento({ vistos: { descuentos }, puesto, al }: Estado): Dice {
  if (!descuentos.activos) return palabra('Los descuentos están', 'Apagados', <Boton onClick={al.encenderDescuentos}>Encenderlos</Boton>)
  const { puntosBase } = descuentos.topes[puesto]
  const [quien, enFrase] = puesto === 'mesero' ? ['El mesero', 'el mesero'] : ['La caja', 'la caja']
  // Con su `key`: al elegir otro puesto empieza otro gesto.
  const pie = <Tope key={puesto} valor={puntosBase / 100} quien={enFrase} al={al} />
  return puntosBase ? porCiento(`${quien} descuenta sin PIN hasta`, enPorciento(puntosBase), pie) : palabra(`${quien} pide PIN`, 'Siempre', pie)
}

const COBRAN = [
  { value: 'piso', label: 'Sí, en su nombre' },
  { value: 'caja', label: 'No, sólo caja' },
] as const
const deCobro = ({ vistos: { cobran }, al }: Estado): Dice =>
  palabra('¿El mesero también cobra?', cobran === 'piso' ? 'Sí' : 'No', <Segmentado etiqueta="El mesero también cobra" opciones={COBRAN} valor={cobran} alCambiar={(v) => void al.cobran(v)} />, 2)

const IVAS = [
  { value: '1600', label: '16 %' },
  { value: '800', label: '8 % frontera' },
]
function deIva({ vistos: { iva }, ventas, al }: Estado): Dice {
  if (iva.puntosBase === 0) return palabra('Tus cuentas van', 'Sin IVA')
  // Uno distinto, de antes, también se ve y se puede volver a él.
  const otro = [ventas.iva, iva].map((i) => String(i.puntosBase)).find((v) => v !== '0' && !IVAS.some((o) => o.value === v))
  const opciones = otro ? [...IVAS, { value: otro, label: `${enPorciento(Number(otro))} %` }] : IVAS
  return porCiento('El IVA es de', enPorciento(iva.puntosBase), <Segmentado etiqueta="Cuánto IVA" opciones={opciones} valor={String(iva.puntosBase)} alCambiar={(v) => al.verIva({ puntosBase: Number(v) })} />)
}
const DICE = { propina: dePropina, descuento: deDescuento, cobro: deCobro, iva: deIva } as const

/** El IVA que se está viendo: en cuánto queda, qué no cambia y el botón que lo pide. */
function Confirma({ e: { ventas, vistos, al }, iva }: { e: Estado; iva: Iva }) {
  const [antes, luego] = [cuentaDe(ventas, 'iva').total, cuentaDe(vistos, 'iva').total]
  const abiertas = lasAbiertas(ventas.cuentasAbiertas)
  return (
    <div className="ac-nota vc-confirma">
      <p role="status">
        <span>{`Lo de $100 se ${antes === luego ? 'sigue cobrando' : 'cobra'} en ${pesos(luego)}.`}</span> {abiertas && <span>{abiertas}</span>}
      </p>
      <Boton onClick={() => void al.confirmarIva()}>{cambioDeIva(ventas.iva, iva).boton}</Boton>
      <Enlazado alTocar={al.dejarIva}>Dejarlo como está</Enlazado>
    </div>
  )
}

function LaNota({ e }: { e: Estado }) {
  const { nota, pendiente, ventas, al } = e
  const enLinea = useEnLinea()
  if (pendiente?.iva) return <Confirma e={e} iva={pendiente.iva} />
  if (nota?.tipo === 'no' && nota.en === 'cifra') {
    return (
      <p className="ac-nota" data-tiembla={nota.vez % 2}>
        <b role="alert" key={nota.vez}>
          {nota.porque}
        </b>
      </p>
    )
  }
  if (!ventas.guardado) {
    // Si tampoco se pudo al reintentar, dice por qué y se puede otra vez.
    const otra = nota?.tipo === 'no' && nota.en === 'guardar' ? nota : null
    return (
      <p className="ac-nota" data-tiembla={otra ? otra.vez % 2 : undefined}>
        <b role="alert" key={otra?.vez}>
          {otra?.porque ?? 'No se guardó'}
        </b>{' '}
        {/* Con su `key`: al lograrlo, el foco no se queda en «Deshacer», que sale en este mismo lugar. */}
        <Enlazado key="reintentar" alTocar={al.reintentar}>
          Reintentar
        </Enlazado>
      </p>
    )
  }
  const guardado = nota?.tipo === 'guardado' ? nota : null
  const deshacer = guardado && ventas.puedeDeshacer && <Enlazado alTocar={() => void al.deshacer()}>Deshacer</Enlazado>
  if (!enLinea) {
    return (
      <p className="ac-nota">
        <b role="status">Sin conexión. Se guarda al volver.</b> {deshacer}
      </p>
    )
  }
  return guardado ? (
    <p className="ac-nota">
      <span>
        Guardado
        {guardado.dice && <span className="vc-ademas">. {guardado.dice}</span>}
      </span>{' '}
      {deshacer}
    </p>
  ) : null
}

export function Cifra({ e }: { e: Estado }) {
  const { antes, grande, letras, lee, pie } = DICE[e.parte](e)
  return (
    <Suelta key={e.parte} i={1} className="ac-dice">
      {/* En el descuento lo dice la barra al moverse. */}
      <p className="sr-only" role={e.parte === 'descuento' ? undefined : 'status'}>
        {lee}
      </p>
      <p aria-hidden className="ac-antes">
        <span key={antes} className="a-cambia">
          {antes}
        </span>
      </p>
      <div aria-hidden className={cx('ac-grande', letras !== undefined && 'ac-palabra')} style={letras ? vars({ '--letras': letras }) : undefined}>
        <Cambia key={letras === undefined ? 'cifra' : lee}>{grande}</Cambia>
      </div>
      {pie && <div className="ac-pie">{pie}</div>}
      <LaNota e={e} />
    </Suelta>
  )
}
