import { ArrowRight01Icon, Call02Icon, Cancel01Icon, Clock01Icon, CreditCardIcon, MoreHorizontalIcon, NoteEditIcon, Tick02Icon, WifiOff01Icon } from '@hugeicons/core-free-icons'
import type { PagoEnPantalla, RenglonEnPantalla } from '@morphiqpos/contracts'
import { useState, type MouseEvent } from 'react'

import type { Billetes } from '~/data/billetes'
import { comoSeLlama, cuantoFalta, estaLista, horaDe, prisaDe, seDevuelve, seOlvido, sinMandar, totalPedido, valorHecho, type LineaLlevar, type Pedido } from '~/data/llevar'
import { platillo } from '~/data/menu'
import { enDinero } from '~/data/restaurante'
import type { SeVenden } from '~/site/datos/ventas-del-motor'
import { centavos } from '~/site/sesion'
import { Ico } from '~/ui/base'
import { diceFaltaDevolver } from '~/ui/caja'
import { ConQueRegresas, useRegreso } from '~/ui/cobro/billetes-de-regreso'
import { losDeEstaCaja } from '~/ui/cobro/pagos'
import { Boton } from '~/ui/controles'
import { Menu, MenuBoton, MenuLista, MenuOpcion, MenuRaya } from '~/ui/menus'
import { Motivos } from '~/ui/motivos'
import { OtraVez, useOtraVez } from '~/ui/otra-vez'
import { Tarjeta } from '~/ui/tarjeta'

import { conEspacios } from './datos'
import { RelojPrometido } from './reloj'

// LA FICHA DE LA BOLSA QUE ESTÁ AL FRENTE: para qué hora es, qué lleva y lo que toca hacer con ella. Lo que se hace poco
// (cambiar la hora, cancelar) vive en su menú, y sólo sale lo que esa bolsa admite.

type Gesto = (e: MouseEvent<HTMLElement>) => void
export type AccionesDeBolsa = {
  entregar: Gesto
  cobrar: Gesto
  /** A Orden: agregarle, quitarle o mandarla. */
  orden: () => void
  corregir: () => void
  cancelar: () => void
  /** Una línea de lo que lleva, abierta. */
  linea: (id: string) => void
}

function Contenido({ lineas, alTocar }: { lineas: readonly LineaLlevar[]; /** Ya pagada no se cambia. */ alTocar?: (id: string) => void }) {
  return (
    <ul className="b-lineas">
      {lineas.map((l, i) => {
        const que = (
          <>
            <span className="tabular-nums">{l.cantidad}</span>
            <span className="min-w-0">
              {platillo(l.platillo).nombre}
              {l.detalle && <span className="mt-0.5 block text-[0.8125rem] font-normal text-suave">{l.detalle}</span>}
            </span>
            <span className="b-linea-va">{l.lista ? <Ico icon={Tick02Icon} size={18} stroke={2} /> : l.sinMandar ? 'Sin mandar' : 'En cocina'}</span>
            <span className="sr-only">{l.lista ? 'ya está en la bolsa' : ''}</span>
          </>
        )
        return (
          <li key={l.id ?? `${l.platillo}-${i}`} data-lista={l.lista ? '' : undefined}>
            {alTocar && l.id ? (
              <button type="button" className="b-linea" onClick={() => alTocar(l.id as string)}>
                {que}
              </button>
            ) : (
              <span className="b-linea">{que}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

const POR_DONDE = { Efectivo: 'en efectivo', Tarjeta: 'a su tarjeta', Transferencia: 'por transferencia', 'Varias formas': 'como lo pagó' } as const

const dice = (p: Pedido) => {
  if (p.devuelto) return 'Cancelada'
  if (p.porDevolver) return 'Cancelada en parte'
  if (p.deAyer) return 'Desde ayer'
  if (estaLista(p)) return p.desde === undefined ? 'Lista' : `Lista hace ${cuantoFalta(p.desde)}`
  return prisaDe(p) === 'mal' ? `${cuantoFalta(p.para)} tarde` : `Faltan ${cuantoFalta(p.para)}`
}

/** El botón que toca. Uno solo, y negro cuando la bolsa ya se puede ir. */
function LoQueSigue({ p, fallo, cobra, ...a }: { p: Pedido; fallo: boolean; cobra: boolean } & Pick<AccionesDeBolsa, 'entregar' | 'cobrar' | 'orden'>) {
  if (p.devuelto)
    return (
      <Boton antes={Tick02Icon} className="w-full" onClick={a.entregar}>
        Quitar de la repisa
      </Boton>
    )
  if (sinMandar(p))
    return (
      <Boton icono={ArrowRight01Icon} className="w-full" onClick={a.orden}>
        {p.lineas.length ? 'Seguir la orden' : 'Elegir platillos'}
      </Boton>
    )
  if (p.pagado)
    return estaLista(p) ? (
      <Boton antes={Tick02Icon} className="w-full" onClick={a.entregar}>
        {fallo ? 'Volver a intentar' : 'Entregar'}
      </Boton>
    ) : null
  if (!cobra) return <p className="a-etiqueta py-2 text-center">La cobra la caja.</p>
  if (p.tarjeta)
    return (
      <Boton tono="secundario" antes={CreditCardIcon} className="w-full" onClick={a.cobrar}>
        Ver el cobro
      </Boton>
    )
  if (estaLista(p))
    return (
      <Boton antes={CreditCardIcon} className="w-full" onClick={a.cobrar}>
        Cobrar y entregar
      </Boton>
    )
  return (
    <Boton tono="secundario" antes={CreditCardIcon} className="w-full" onClick={a.cobrar}>
      Cobrar de una vez
    </Boton>
  )
}

export function FichaDeBolsa({ p, fallo, cobra, ...a }: { p: Pedido; /** Se quiso entregar y no llegó. */ fallo: boolean; /** Quien entró puede cobrar (Ventas y cobro). */ cobra: boolean } & AccionesDeBolsa) {
  const prisa = prisaDe(p)
  const lista = estaLista(p)
  const olvidada = seOlvido(p)
  const abierta = !p.pagado && !p.devuelto
  return (
    <Tarjeta i={1} className="b-ficha">
      <header className="b-ficha-cab">
        <RelojPrometido para={p.para} prisa={prisa} lista={lista} />
        <div className="min-w-0">
          <p className="b-ficha-hora">{horaDe(p.para)}</p>
          <p className="b-ficha-va" data-prisa={p.devuelto || p.porDevolver ? undefined : olvidada ? 'alerta' : lista ? 'lista' : prisa}>
            {dice(p)}
          </p>
        </div>
        <div className="b-ficha-mas">
          {p.telefono && (
            <a className="a-redondo b-llamar" href={`tel:+52${p.telefono}`} aria-label={`Llamar a ${comoSeLlama(p)}, ${conEspacios(p.telefono)}`}>
              <Ico icon={Call02Icon} size={19} />
            </a>
          )}
          {!p.devuelto && (
            <Menu>
              <MenuBoton redondo talla="chico" aria-label={`Más de la bolsa de ${comoSeLlama(p)}`}>
                <Ico icon={MoreHorizontalIcon} size={20} />
              </MenuBoton>
              <MenuLista align="end">
                <MenuOpcion icono={Clock01Icon} onSelect={a.corregir}>
                  Cambiar hora o nombre
                </MenuOpcion>
                {abierta && (
                  <MenuOpcion icono={NoteEditIcon} onSelect={a.orden}>
                    Cambiar lo que lleva
                  </MenuOpcion>
                )}
                <MenuRaya />
                <MenuOpcion icono={Cancel01Icon} destructive onSelect={a.cancelar}>
                  {p.pagado ? 'Cancelar y devolver' : 'Cancelar el pedido'}
                </MenuOpcion>
              </MenuLista>
            </Menu>
          )}
        </div>
      </header>
      <Contenido lineas={p.lineas} alTocar={abierta ? a.linea : undefined} />
      <footer className="b-ficha-pie">
        <div className="b-paga">
          <span>
            {p.devuelto ? 'Devuelto' : p.porDevolver ? 'Falta devolver' : p.pagado ? 'Pagado' : p.tarjeta ? (p.tarjeta === 'enCamino' ? 'Su tarjeta va en camino' : 'No se sabe si pasó su tarjeta') : p.parte ? 'Falta por cobrar' : 'Paga al recoger'}
            {p.pagado && <span className="font-normal text-suave"> {p.devuelto ? POR_DONDE[p.pagado] : p.porDevolver ? diceFaltaDevolver(p.porDevolver, p.porDevolver.length > 1) : `con ${p.pagado.toLowerCase()}`}</span>}
          </span>
          <span className="b-total">{enDinero(p.porDevolver ? centavos(seDevuelve(p)) : totalPedido(p))}</span>
        </div>
        {fallo && (
          <p role="alert" className="b-fallo">
            <Ico icon={WifiOff01Icon} size={18} />
            Sin conexión. La bolsa sigue aquí.
          </p>
        )}
        <LoQueSigue p={p} fallo={fallo} cobra={cobra} entregar={a.entregar} cobrar={a.cobrar} orden={a.orden} />
      </footer>
    </Tarjeta>
  )
}

const PORQUES = ['No vino por él', 'Ya no lo quiso', 'Nos equivocamos'] as const

const useConQueRegresa = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useRegreso : () => null
const deEstaCaja = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? losDeEstaCaja : () => null
const useSiSeVende = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? useOtraVez : () => null
const NINGUNO: readonly PagoEnPantalla[] = []
const NADA: readonly RenglonEnPantalla[] = []

/**
 * Se cancela entera: qué pasa con el dinero y con lo que ya se cocinó, antes de hacerlo. Sólo con el motor, `pagos`: con qué se pagó, y
 * `renglones`: lo que lleva. De la ya pagada se dice si lo que salió del almacén se puede volver a vender.
 */
export function CancelarBolsa({ p, pagos = NINGUNO, renglones = NADA, no, alDejar, alCancelar }: { p: Pedido; pagos?: readonly PagoEnPantalla[]; renglones?: readonly RenglonEnPantalla[]; /** Por qué no se puede devolver. */ no?: string; alDejar: () => void; alCancelar: (motivo: string, boton: HTMLElement, seVenden: SeVenden, billetes?: Billetes) => void }) {
  const van = deEstaCaja(pagos)
  const regreso = useConQueRegresa(van?.salen ?? pagos)
  const suComida = useSiSeVende(p.pagado ? renglones : NADA)
  const [motivo, setMotivo] = useState<(typeof PORQUES)[number] | null>(seOlvido(p) ? PORQUES[0] : null)
  const total = enDinero(p.pagado ? (van?.aviso && van.sale > 0 ? van.sale / 100 : seDevuelve(p)) : totalPedido(p))
  const hecho = valorHecho(p)
  return (
    <Tarjeta i={1} className="b-ficha b-cancela">
      <h2 className="text-[1.625rem] leading-tight font-light tracking-[-0.03em]">{p.pagado ? 'Cancelar y devolver' : 'Cancelar el pedido'}</h2>
      <dl className="b-cuentas">
        <div>
          <dt>
            {p.pagado ? 'Se le devuelve' : 'No se cobra'}
            {p.pagado && <span className="font-normal text-suave"> {POR_DONDE[p.pagado]}</span>}
          </dt>
          <dd>{total}</dd>
        </div>
        {/* Lo pagado se devuelve entero; lo que no se había cobrado, se pierde. */}
        {!p.pagado && hecho > 0 && (
          <div>
            <dt>
              Ya cocinado<span className="font-normal text-suave"> se pierde</span>
            </dt>
            <dd className="text-mal">{enDinero(hecho)}</dd>
          </div>
        )}
      </dl>
      {p.pagado && van?.aviso && <p className="mb-5 text-[0.9375rem] font-medium text-pretty">{van.aviso}</p>}
      {suComida && <OtraVez className="mb-5" preguntas={suComida.preguntas} alContestar={suComida.alContestar} />}
      <Motivos titulo="¿Por qué?" opciones={PORQUES} valor={motivo} alElegir={setMotivo} />
      {regreso && <ConQueRegresas r={regreso} />}
      {no && (
        <p role="status" className="mt-4 text-[0.875rem] text-pretty text-alerta">
          {no}
        </p>
      )}
      <footer className="b-ficha-pie b-nueva-pie">
        <Boton tono="secundario" onClick={alDejar}>
          Regresar
        </Boton>
        <Boton className="flex-1" disabled={!motivo || !!no || suComida?.falta || (!!van?.aviso && !van.sale)} onClick={(e) => motivo && alCancelar(motivo, e.currentTarget, suComida?.seVenden ?? [], regreso?.billetes)}>
          {p.pagado ? `Devolver ${total}` : 'Cancelar el pedido'}
        </Boton>
      </footer>
    </Tarjeta>
  )
}
