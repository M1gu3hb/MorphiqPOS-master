import { useState } from 'react'

import { elDiaDeMuestra, rayasDeHoras, rayasDeVenta, topeDe, type ElDia, type UnDia } from '~/data/dia'
import { esDeLlevar } from '~/data/llevar'
import { METAS_TURNO, SEMANA_CORTA, SEMANA_LARGA } from '~/data/metas'
import { FORMAS_DESPUES } from '~/data/reportes'
import { enServicio, esperaCobro, fechaLarga, hora, MESAS, miles, mxn, mxn0, NEGOCIO } from '~/data/restaurante'
import { diaDelMotor, type VistaDelDia } from '~/site/datos/dia-vivo'
import { MOTOR } from '~/site/datos/encendido'
import { LA_CAMBIAN, useSoloLaVe } from '~/site/datos/puestos'
import { useNegocio } from '~/site/negocio-vivo'
import { useSesion } from '~/site/sesion'
import { cx, vars } from '~/ui/base'
import { Cifra, Matriz, MatrizCuenta } from '~/ui/cifra'
import { Boton, BotonEnlace, Segmentado } from '~/ui/controles'
import { Comparacion, Estado } from '~/ui/estado'
import { AnilloMesas, Barras, GraficaHoras, Reparto, type BarraHora } from '~/ui/graficas'
import { Anillos, Area, BarraFila, BarrasH, GrupoGrafica, LineaAyer, MapaCalor, Medidor, type MetaAnillo } from '~/ui/graficas2'
import { FichaLiquida } from '~/ui/ficha-liquida'
import { Heroes, Suelta, Tarjeta } from '~/ui/tarjeta'

import { PorAtender } from './piezas/por-atender'

// Dashboard del día: lo que el dueño de MorphiqPOS quiere saber de un vistazo a las 19:40.
// Cada gráfica responde una pregunta: ¿a qué hora vendo? (barras por hora) · ¿voy a llegar a la meta? (medidor) ·
// ¿voy mejor que ayer? (acumulado con ayer fantasma) · ¿qué se pide? (barras horizontales) · ¿cómo va la semana? (área) ·
// ¿cómo va el turno? (anillos) · ¿cuándo se llena el salón? (mapa de calor).
// Orden de entrada (las del mismo número llegan juntas): 0 título · 1 la venta · 2–3 las fichas, la meta y el contra-ayer ·
// 4 lo más pedido, propinas y semana · 5 el turno y el mapa. Las tarjetas grandes se pueden despegar. Al cambiar «Hoy / Ayer» las gráficas pasan de un valor al otro.
// De dónde sale cada cosa: data/dia.ts. Un día sin ventas, o un negocio que apenas abre, lo dice con palabras: no dibuja ceros.

const nada = () => {}
let muestra: VistaDelDia | undefined
const useMuestra = (): VistaDelDia => (muestra ??= { dia: elDiaDeMuestra(), abierto: true, reintentar: nada })
const useElDia = diaDelMotor ? diaDelMotor.useElDia : useMuestra
/** Las del salón, sin las bolsas para llevar. */
const useMesasAhora = MOTOR ? () => useSesion().mesas.filter((m) => !esDeLlevar(m.n)) : () => MESAS
/** En lugar de una cifra que todavía no existe. */
const Espera = ({ children }: { children: string }) => <p className="mt-2.5 text-[0.9375rem] text-pretty text-suave">{children}</p>

const RANGOS = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
] as const

const huboVentas = (dia: UnDia) => dia.horas.some((h) => !h.pronostico && h.venta !== 0)
const comoVa = (h: UnDia['horas'][number]) => (h.pronostico ? ' estimado' : h.parcial ? ' hasta ahora' : '')

function barrasDe(dia: UnDia, elAyer: UnDia): BarraHora[] {
  const ayer = huboVentas(elAyer) ? elAyer.horas : []
  return dia.horas.map((h, j) => ({
    clave: String(h.hora),
    valor: h.venta,
    antes: dia.id === 'hoy' && !h.pronostico ? ayer[j]?.venta : undefined,
    pronostico: h.pronostico,
    ahora: h.parcial,
    texto: h.pronostico && !h.venta ? hora(h.hora) : `${hora(h.hora)} · ${mxn0(h.venta)}${comoVa(h)}`,
  }))
}

function Venta({ dia, d }: { dia: UnDia; d: ElDia }) {
  const hoy = dia.id === 'hoy'
  const hubo = huboVentas(dia)
  const mejor = hubo ? dia.horas.filter((h) => !h.pronostico).reduce((a, b) => (b.venta > a.venta ? b : a)) : null
  const estima = d.hoy.horas.some((h) => h.pronostico && h.venta > 0)
  const barras = barrasDe(dia, d.ayer)
  const [primera, ultima] = [dia.horas[0]!.hora, dia.horas.at(-1)!.hora]
  return (
    <Tarjeta i={1} hueco="g-venta lg:col-span-7 lg:row-span-2" className="flex flex-col p-6 sm:p-8" despega="venta" nombre="la venta del día">
      <h2 className="a-etiqueta">{hoy ? 'Venta de hoy' : 'Venta de ayer'}</h2>
      {hubo ? (
        <Cifra valor={dia.venta} decimales={2} prefijo="$" lectura={mxn(dia.venta)} className="mt-2 text-[clamp(3.25rem,8.4vw,6.75rem)]" />
      ) : (
        <p className="mt-2 text-[clamp(2rem,4.4vw,3.25rem)] leading-[1.08] font-light tracking-[-0.035em] text-balance">{hoy ? 'Todavía no hay ventas' : 'No hubo ventas'}</p>
      )}
      {/* Debajo de la cifra, sólo la cifra de apoyo con su rótulo: la comparación ya está en el titular y en «Hoy contra ayer». */}
      <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <p className="text-[0.9375rem] text-suave">
          {dia.cierreEstimado ? (
            <>
              Cierre estimado <span className="font-medium text-tinta tabular-nums">{mxn0(dia.cierreEstimado)}</span>
            </>
          ) : (
            mejor && (
              <>
                Mejor hora <span className="font-medium text-tinta tabular-nums">{hora(mejor.hora)}</span>
              </>
            )
          )}
        </p>
      </div>
      <GraficaHoras
        className="mt-auto pt-14"
        barras={hubo || barras.some((b) => b.valor > 0 || !!b.antes) ? barras : []}
        vacia={d.nuevo ? 'Con la primera cuenta que cobres se dibuja aquí, hora por hora. Lo más pedido, las propinas y la semana salen de ahí mismo.' : 'Aquí se dibuja hora por hora'}
        etiqueta={`Venta por hora de ${dia.nombre.toLowerCase()}, de las ${primera} a las ${ultima} horas.${mejor ? ` La mejor hora fue las ${mejor.hora} con ${mxn0(mejor.venta)}` : ' Todavía sin ventas'}`}
      />
      {/* Las dos leyendas comparten sitio: la tarjeta no cambia de alto al pasar de hoy a ayer. */}
      <div className="mt-4 grid text-[0.75rem] text-suave">
        <ul aria-hidden={hoy ? undefined : true} className={cx('col-start-1 row-start-1 flex flex-wrap gap-x-5 gap-y-1.5', !hoy && 'invisible')}>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-1.5 rounded-full bg-tinta" /> Esta hora
          </li>
          {estima && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="a-rayado h-2.5 w-1.5 rounded-full shadow-[inset_0_0_0_1px_var(--a-raya)]" style={vars({ '--a-rayado': 'var(--a-tinta-suave)' })} /> Pronóstico
            </li>
          )}
          {huboVentas(d.ayer) && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="h-0.5 w-3 rounded-full bg-tinta/55" /> Ayer
            </li>
          )}
          <li className="ml-auto tabular-nums">Corte {d.hoy.corte}</li>
        </ul>
        <ul aria-hidden={hoy ? true : undefined} className={cx('col-start-1 row-start-1 flex flex-wrap gap-x-5 gap-y-1.5', hoy && 'invisible')}>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-1.5 rounded-full bg-tinta" /> Mejor hora
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-1.5 rounded-full bg-[var(--g-tenue)]" /> Otras horas
          </li>
          {d.ayer.corte && <li className="ml-auto tabular-nums">Corte {d.ayer.corte}</li>}
        </ul>
      </div>
    </Tarjeta>
  )
}

function TicketPromedio({ dia }: { dia: UnDia }) {
  const ticket = dia.tickets ? dia.venta / dia.tickets : 0
  // Siete valores parecidos (de $296 a $333) dibujados desde cero se ven iguales: se dibujan desde una base por debajo
  // del mínimo (el mínimo menos la mitad del rango, redondeado a decenas), así la diferencia se ve y ninguna queda en cero.
  // El día que no se abrió no cuenta: se queda en su raya de abajo.
  const tickets = dia.sieteTickets
  const suyos = tickets.filter((t) => t > 0)
  const menor = Math.min(...suyos)
  const mayor = Math.max(...suyos)
  const base = Math.max(0, Math.floor((menor - (mayor - menor) / 2) / 10) * 10)
  return (
    <FichaLiquida i={2} className="flex flex-col p-5">
      <h2 className="a-etiqueta">Ticket promedio</h2>
      {ticket > 0 ? (
        <Cifra valor={ticket} decimales={2} prefijo="$" lectura={mxn(ticket)} className="mt-1.5 text-[clamp(2.25rem,4.4vw,3rem)]" />
      ) : (
        <Espera>{dia.id === 'hoy' ? 'Sale con la primera cuenta que cobres' : 'Ese día no se cobró ninguna cuenta'}</Espera>
      )}
      {ticket > 0 && dia.ticketPromedioAntes > 0 && (
        <div className="mt-2.5">
          <Comparacion cambio={ticket / dia.ticketPromedioAntes - 1} />
        </div>
      )}
      {suyos.length > 1 && (
        <Barras
          className="mt-auto pt-5"
          alto={64}
          datos={tickets}
          base={base}
          etiqueta={`Ticket promedio de los últimos siete días, entre ${mxn0(menor)} y ${mxn0(mayor)}${ticket > 0 ? `; el último, ${mxn(ticket)}` : ''}`}
        />
      )}
    </FichaLiquida>
  )
}

function MesasAhora({ hoy }: { hoy: boolean }) {
  const mesas = useMesasAhora()
  const [ocupadas, cuenta] = [mesas.filter((m) => enServicio(m.estado)).length, mesas.filter((m) => esperaCobro(m.estado)).length]
  const [libres, reservadas] = (['libre', 'reservada'] as const).map((cual) => mesas.filter((m) => m.estado === cual).length)
  return (
    <FichaLiquida i={3} className="flex flex-col p-5">
      {/* En la vista de ayer esta ficha sigue siendo de este momento: lo dice a la vista. */}
      <h2 className="a-etiqueta">{hoy ? 'Mesas ahora' : 'Mesas ahora, hoy'}</h2>
      <AnilloMesas
        mesas={mesas}
        className="mx-auto mt-3 w-[min(100%,9.5rem)]"
        vacia="Aquí se ven tus mesas"
        etiqueta={`${ocupadas} de ${mesas.length} mesas ocupadas; ${cuenta} pidieron la cuenta, ${reservadas} reservadas y ${libres} libres`}
      >
        <Cifra valor={ocupadas} className="text-[2.5rem]" />
        <p className="a-etiqueta -mt-0.5">de {mesas.length}</p>
      </AnilloMesas>
      {mesas.length > 0 && (
        <p className="mt-auto flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-4 text-[0.8125rem] text-suave">
          {(cuenta > 0 || !MOTOR) && <Estado tono="alerta">{cuenta} por cobrar</Estado>}
          <span className="tabular-nums">{libres === 1 ? '1 libre' : `${libres} libres`}</span>
        </p>
      )}
    </FichaLiquida>
  )
}

function ComandaAMesa({ dia, d }: { dia: UnDia; d: ElDia }) {
  const { comanda, estancia } = dia
  // En la demostración es la de este momento también en la vista de ayer; con el motor, cada día trae la suya.
  const rotulo = dia.id === 'hoy' ? 'Comanda a mesa' : MOTOR ? 'Comanda a mesa, ayer' : 'Comanda a mesa, ahora'
  const tarda = comanda !== null && comanda.minutos >= d.tarde
  return (
    <FichaLiquida i={3} className="flex flex-col p-5">
      <h2 className="a-etiqueta">{rotulo}</h2>
      {comanda ? (
        <>
          {/* Minutos y segundos, cada uno con su unidad. */}
          <p role="img" aria-label={`${comanda.minutos} minutos ${comanda.segundos} segundos`} className="mt-4 flex min-w-0 items-end gap-1.5">
            <Matriz texto={String(comanda.minutos)} alto={52} />
            <span className="a-etiqueta mr-1 pb-0.5">min</span>
            <Matriz texto={String(comanda.segundos).padStart(2, '0')} alto={52} />
            <span className="a-etiqueta pb-0.5">s</span>
          </p>
          <div className="mt-2.5">
            <Estado tono={tarda ? 'alerta' : 'bien'}>
              {tarda ? 'Sobre' : 'Bajo'} la meta de {d.tarde}{'\u00a0'}min
            </Estado>
          </div>
        </>
      ) : (
        <Espera>Sale cuando marques en Cocina los platillos servidos</Espera>
      )}
      {/* La estancia es otra medida: su propio renglón, con su rótulo. */}
      {estancia !== null && (
        <p className="mt-auto pt-5 text-[0.8125rem] text-suave">
          <span className="block">Estancia promedio</span>
          <span className="font-medium text-tinta tabular-nums">{estancia}{'\u00a0'}min</span> por mesa
        </p>
      )}
    </FichaLiquida>
  )
}

function Fichas({ dia, d }: { dia: UnDia; d: ElDia }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:col-span-5 lg:row-span-2">
      <TicketPromedio dia={dia} />

      <FichaLiquida i={2} solida className="flex flex-col p-5">
        <h2 className="a-etiqueta">Tickets</h2>
        {dia.tickets > 0 ? <MatrizCuenta valor={dia.tickets} alto={68} lectura={`${dia.tickets} tickets`} className="mt-4" /> : <Espera>{dia.id === 'hoy' ? 'Ninguno todavía' : 'Ninguno ese día'}</Espera>}
        {dia.gente && (
          <p className="mt-auto pt-5 text-[0.8125rem] text-suave">
            <span className="font-medium text-tinta tabular-nums">{miles(dia.comensales)}</span> {dia.comensales === 1 ? 'comensal' : 'comensales'}
            <br />
            <span className="tabular-nums">{dia.gente.por.toFixed(1)}</span> por {dia.gente.de}
          </p>
        )}
      </FichaLiquida>

      <MesasAhora hoy={dia.id === 'hoy'} />
      <ComandaAMesa dia={dia} d={d} />
    </div>
  )
}

function Platillos({ dia, d }: { dia: UnDia; d: ElDia }) {
  // La escala es la misma en los dos días: así al cambiar de día las barras suben o bajan de verdad.
  const max = topeDe(d, (x) => x.platillos.map((p) => p.vendidos))
  const cuando = dia.id === 'hoy' ? 'hoy' : 'ayer'
  return (
    <Tarjeta i={4} hueco="lg:col-span-5" className="p-6 sm:p-7" despega="platillos" nombre="lo más pedido">
      <h2 className="a-etiqueta">Lo más pedido {cuando}</h2>
      <BarrasH
        className="mt-4"
        max={max}
        vacia={dia.id === 'hoy' ? 'Con la primera cuenta que cobres, aquí sale lo que más se pide' : 'Ayer no se cobró ningún platillo'}
        etiqueta={`Lo más pedido ${cuando}: ${dia.platillos
          .slice(0, 3)
          .map((p) => `${p.nombre}, ${Math.round(p.vendidos)}`)
          .join('; ')}`}
        filas={dia.platillos.map((p) => ({
          clave: p.nombre,
          nombre: p.nombre,
          detalle: p.detalle,
          valor: p.vendidos,
          texto: <Cifra valor={Math.round(p.vendidos)} />,
        }))}
      />
    </Tarjeta>
  )
}

const mesasTexto = (n: number) => (n === 1 ? '1 mesa' : `${n} mesas`)
/** Con el motor cuentan también las bolsas para llevar. */
const cuentasTexto = (n: number) => (n === 1 ? '1 cuenta' : `${n} cuentas`)

function Propinas({ dia, d }: { dia: UnDia; d: ElDia }) {
  const max = topeDe(d, (x) => x.deQuien.map((m) => m.propina))
  return (
    <Tarjeta i={4} hueco="lg:col-span-4" className="p-6 sm:p-7" despega="propinas" nombre="las propinas">
      <h2 className="a-etiqueta">Propinas</h2>
      {dia.propinas === 0 && <Espera>{dia.id === 'hoy' ? 'Todavía nadie ha dejado propina' : 'Ayer no hubo propinas'}</Espera>}
      {dia.propinas !== 0 && <Cifra valor={dia.propinas} decimales={2} prefijo="$" lectura={mxn(dia.propinas)} className="mt-1.5 text-[2.5rem]" />}
      {dia.propinas > 0 && dia.venta > 0 && <p className="a-etiqueta mt-1 tabular-nums">{((dia.propinas / dia.venta) * 100).toFixed(1)} % de la venta</p>}
      <GrupoGrafica as="ul" className="mt-5 space-y-3">
        {dia.deQuien.map((m, j) => (
          <li key={m.nombre} className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-x-3">
            <span aria-hidden className={cx('grid size-9 place-items-center rounded-full text-[0.6875rem] font-semibold', j === 0 ? 'bg-tinta text-papel' : 'bg-hundido text-suave')}>
              {m.iniciales}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[0.875rem] font-medium">{m.nombre}</span>
              <BarraFila className="mt-1.5" valor={m.propina / max} j={j * 2} resalta={j === 0} />
            </span>
            <span className="text-right text-[0.875rem] tabular-nums">
              {mxn0(m.propina)}
              <span className="a-etiqueta block">{MOTOR ? cuentasTexto(m.mesas) : mesasTexto(m.mesas)}</span>
            </span>
          </li>
        ))}
      </GrupoGrafica>
      {dia.losDemas && (
        <p className="a-etiqueta mt-3 tabular-nums">
          {dia.losDemas.cuantos === 1 ? 'Y una persona más' : `Y ${dia.losDemas.cuantos} personas más`}, {mxn0(dia.losDemas.propina)}
        </p>
      )}
    </Tarjeta>
  )
}

function Semana({ d }: { d: ElDia }) {
  const { semana, pagos } = d
  const mejor = semana.reduce((a, b) => (b.venta > a.venta ? b : a))
  const total = semana.reduce((s, x) => s + x.venta, 0)
  const hubo = semana.some((x) => x.venta !== 0)
  return (
    <Tarjeta i={4} hueco="lg:col-span-3" className="flex flex-col p-6 sm:p-7">
      <h2 className="a-etiqueta">Últimos 7 días</h2>
      {hubo && <p className="mt-1.5 text-[1.5rem] font-light tracking-[-0.03em] tabular-nums">{mxn0(total)}</p>}
      <Area
        className="mt-4"
        datos={hubo ? semana.map((x) => x.venta) : []}
        textos={semana.map((x, j) => `${j === semana.length - 1 ? 'Hoy' : x.nombre} · ${mxn0(x.venta)}`)}
        marcas={semana.map((x) => x.dia)}
        ancho={220}
        alto={92}
        vacia="Sin ventas en estos siete días"
        etiqueta={`Venta de los últimos siete días. El mejor fue el ${mejor.nombre} con ${mxn0(mejor.venta)}; hoy va en ${mxn0(d.hoy.venta)}`}
      />
      {hubo && (
        <dl className="mt-5 space-y-2 text-[0.8125rem]">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-suave">Mejor día, {mejor.nombre}</dt>
            <dd className="font-medium tabular-nums">{mxn0(mejor.venta)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-suave">Promedio diario</dt>
            <dd className="font-medium tabular-nums">{mxn0(total / semana.length)}</dd>
          </div>
        </dl>
      )}
      {hubo && <h3 className="a-etiqueta mt-auto pt-6">Cómo se pagó la semana</h3>}
      {hubo && pagos.length === 0 && <p className="mt-3 text-[0.8125rem] text-suave">{FORMAS_DESPUES}</p>}
      {hubo && pagos.length > 0 && (
        <Reparto className="mt-3" partes={pagos.map((p) => ({ nombre: p.metodo, parte: p.parte }))} etiqueta={`Formas de pago de la semana: ${pagos.map((p) => `${p.metodo.toLowerCase()} ${Math.round(p.parte * 100)} por ciento`).join(', ')}`} />
      )}
    </Tarjeta>
  )
}

const pctTexto = (n: number) => `${Math.round(n * 100)}\u00a0%`
/** Las horas del acumulado: «15 h» en el eje y «19:40» cuando el punto cae a media hora. */
const horaAcum = (x: number) => (Number.isInteger(x) ? `${x > 24 ? x - 24 : x} h` : `${Math.floor(x) % 24}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`)

function lecturasMeta(dia: UnDia, meta: number) {
  const falta = meta - dia.venta
  const hoy = dia.id === 'hoy'
  return (
    <>
      {falta > 0 ? (
        <span className="text-[0.8125rem] text-suave">
          {hoy ? 'Faltan' : 'Faltaron'} <span className="font-medium text-tinta tabular-nums">{mxn0(falta)}</span>
        </span>
      ) : (
        <Estado tono="bien">Meta cumplida</Estado>
      )}
      {dia.cierreEstimado && (
        <span className="text-[0.8125rem] text-suave">
          {/* Ya cumplida, no «va a llegar»: sólo en cuánto cierra. */}
          {falta > 0 ? (
            <>
              <Estado tono={dia.cierreEstimado >= meta ? 'bien' : 'alerta'}>{dia.cierreEstimado >= meta ? 'Va a llegar' : 'No va a llegar'}</Estado> con un cierre de
            </>
          ) : (
            'Cierre estimado'
          )}{' '}
          <span className="font-medium text-tinta tabular-nums">{mxn0(dia.cierreEstimado)}</span>
        </span>
      )}
    </>
  )
}

/** ¿Voy a llegar a la meta? El medidor de media luna contra la meta de venta del día. */
function Meta({ dia, d, hueco = 'lg:col-span-4' }: { dia: UnDia; d: ElDia; hueco?: string }) {
  // La que puso la dueña en «El negocio».
  const meta = useNegocio().metaDia / 100
  const soloVe = useSoloLaVe()
  if (meta <= 0)
    return (
      <Tarjeta i={3} hueco={hueco} className="flex flex-col p-6 sm:p-7">
        <h2 className="a-etiqueta">Meta del día</h2>
        <Espera>{soloVe ? `Todavía no hay una. La pone ${LA_CAMBIAN}, en «El negocio».` : 'Dile cuánto quieres vender al día y aquí ves si vas a llegar.'}</Espera>
        {!soloVe && (
          <div className="mt-auto pt-5">
            <BotonEnlace a="el-negocio" tono="secundario" talla="chico">
              Poner la meta
            </BotonEnlace>
          </div>
        )}
      </Tarjeta>
    )
  const avance = dia.venta / meta
  const falta = meta - dia.venta
  const hoy = dia.id === 'hoy'
  return (
    <Tarjeta i={3} hueco={hueco} className="flex flex-col p-6 sm:p-7">
      <h2 className="a-etiqueta">Meta del día</h2>
      <div className="my-auto pt-5">
        <Medidor
          valor={avance}
          inicio={mxn0(0)}
          fin={mxn0(meta)}
          etiqueta={`${hoy ? 'Hoy' : 'Ayer'} ${hoy ? 'lleva' : 'cerró con'} ${mxn0(dia.venta)} de la meta de ${mxn0(meta)}, ${pctTexto(avance)}${falta > 0 ? `; ${hoy ? 'faltan' : 'faltaron'} ${mxn0(falta)}` : '; meta cumplida'}`}
        >
          <Cifra valor={Math.round(avance * 100)} sufijo="%" lectura={pctTexto(avance)} className="text-[clamp(2.25rem,3.4vw,3rem)]" />
        </Medidor>
      </div>
      {/* Si ayer lleva menos lecturas, se reserva el sitio de las de hoy: la tarjeta no cambia de alto al cambiar de día. */}
      <div className="grid pt-5">
        <div className="col-start-1 row-start-1 flex flex-col items-start gap-1.5">{lecturasMeta(dia, meta)}</div>
        {!hoy && (
          <div aria-hidden className="invisible col-start-1 row-start-1 flex flex-col items-start gap-1.5">
            {lecturasMeta(d.hoy, meta)}
          </div>
        )}
      </div>
    </Tarjeta>
  )
}

/** ¿Voy mejor que ayer? La venta acumulada de hoy contra la de ayer, que se queda de fondo como línea fantasma. */
function ContraAyer({ vista, d }: { vista: UnDia['id']; d: ElDia }) {
  const { hoy, ayer, acumulado } = d
  const antes = hoy.referencia.venta
  const cambio = hoy.venta / antes - 1
  const seCompara = antes > 0 && hoy.venta > 0
  const [primera, ultima] = [acumulado.ayer[0]!.x, acumulado.ayer.at(-1)!.x]
  const porCiento = `${Math.abs(cambio * 100).toFixed(1)} por ciento ${cambio < 0 ? 'menos' : 'más'} que ayer a esta hora`
  return (
    <Tarjeta i={3} hueco="lg:col-span-8" className="flex flex-col p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="a-etiqueta">{vista === 'hoy' ? 'Hoy contra ayer, lo acumulado' : 'Hoy contra ayer, lo acumulado hasta ahora'}</h2>
          <p className="mt-1 text-[0.8125rem] text-suave tabular-nums">
            {hoy.venta === 0 ? (
              `A las ${d.hora} todavía no hay ventas`
            ) : (
              <>
                A las {d.hora} llevas <span className="font-medium text-tinta">{mxn0(hoy.venta)}</span>
              </>
            )}
            {antes !== 0 ? `; ayer a esta hora, ${mxn0(antes)}` : ayer.venta !== 0 ? '; ayer a esta hora no había ventas' : '; ayer no hubo ventas'}
          </p>
        </div>
        {seCompara && <Comparacion cambio={cambio} contra="ayer a esta hora" talla="grande" />}
      </div>
      <LineaAyer
        className="mt-auto pt-8"
        hoy={hoy.venta !== 0 || ayer.venta !== 0 ? acumulado.hoy : []}
        ayer={acumulado.ayer}
        ayerAhora={antes}
        ticksX={rayasDeHoras(acumulado.ayer)}
        ticksY={rayasDeVenta(Math.max(...[...acumulado.hoy, ...acumulado.ayer].map((p) => p.y)))}
        formato={mxn0}
        textoX={horaAcum}
        formatoEje={(v) => (v >= 1000 ? `$${v / 1000}k` : `$${v}`)}
        nombreHoy="Hoy"
        nombreAyer="Ayer"
        vacia={hoy.venta === 0 && ayer.venta === 0 ? 'Con las ventas de hoy se dibuja aquí' : 'Se dibuja en cuanto empiece el servicio'}
        etiqueta={`Venta acumulada del día, de las ${primera % 24} a las ${ultima > 24 ? ultima - 24 : ultima} horas. Hoy lleva ${mxn0(hoy.venta)} a las ${d.hora}${seCompara ? `, ${porCiento} (${mxn0(antes)})` : ''}. Ayer cerró con ${mxn0(ayer.venta)}`}
      />
    </Tarjeta>
  )
}

/** ¿Cómo va el turno? Tres metas, cada una un anillo: comensales, ticket promedio y comandas que salen a tiempo. */
function Turno({ dia, aTiempo, tarde }: { dia: UnDia; aTiempo: number; tarde: number }) {
  const ticket = dia.venta / dia.tickets
  const cifra = 'text-[clamp(1.5rem,2.2vw,1.875rem)]'
  const metas: MetaAnillo[] = [
    {
      clave: 'comensales',
      nombre: 'Comensales',
      valor: dia.comensales / METAS_TURNO.comensales,
      centro: <Cifra valor={dia.comensales} className={cifra} />,
      pie: dia.comensales >= METAS_TURNO.comensales ? 'Meta lograda' : `Faltan ${METAS_TURNO.comensales - dia.comensales} de ${METAS_TURNO.comensales}`,
    },
    {
      clave: 'ticket',
      nombre: 'Ticket promedio',
      valor: ticket / METAS_TURNO.ticket,
      centro: <Cifra valor={Math.round(ticket)} prefijo="$" className={cifra} />,
      pie: ticket >= METAS_TURNO.ticket ? 'Meta lograda' : `Meta ${mxn0(METAS_TURNO.ticket)}`,
    },
    {
      clave: 'cocina',
      nombre: `Comandas en menos de ${tarde} min`,
      valor: aTiempo / METAS_TURNO.aTiempo,
      centro: <Cifra valor={Math.round(aTiempo * 100)} sufijo="%" className={cifra} />,
      pie: aTiempo >= METAS_TURNO.aTiempo ? 'Meta lograda' : `Meta ${pctTexto(METAS_TURNO.aTiempo)}`,
    },
  ]
  return (
    <Tarjeta i={5} hueco="lg:col-span-5" className="flex flex-col p-6 sm:p-7">
      <h2 className="a-etiqueta">Metas del turno</h2>
      <div className="my-auto pt-6">
        <Anillos
          metas={metas}
          etiqueta={`Metas del turno de ${dia.nombre.toLowerCase()}: ${dia.comensales} comensales de ${METAS_TURNO.comensales}; ticket promedio ${mxn0(ticket)} con meta de ${mxn0(METAS_TURNO.ticket)}; ${pctTexto(aTiempo)} de las comandas en menos de ${tarde} minutos, con meta de ${pctTexto(METAS_TURNO.aTiempo)}`}
        />
      </div>
    </Tarjeta>
  )
}

/** ¿Cuándo se llena el salón? Ocupación promedio por día y hora; la celda de ahora lleva un anillo. */
function MapaSalon({ d, solo }: { d: ElDia; /** Sin «Metas del turno» a un lado. */ solo: boolean }) {
  const { salon } = d
  const deCuando = salon?.semanas === 1 ? 'de la última semana' : `de las últimas ${salon?.semanas} semanas`
  const pico = (salon?.valores ?? []).flatMap((f, r) => f.map((v, c) => ({ v, r, c }))).reduce((a, b) => (b.v > a.v ? b : a), { v: 0, r: 0, c: 0 })
  const horas = salon?.horas ?? []
  return (
    <Tarjeta i={5} hueco={solo ? 'lg:col-span-12' : 'lg:col-span-7'} className="flex flex-col p-6 sm:p-7">
      <h2 className="a-etiqueta">Cuándo se llena el salón</h2>
      {salon && <p className="mt-1 text-[0.8125rem] text-suave">Mesas ocupadas, promedio {deCuando}</p>}
      <MapaCalor
        className={salon ? 'mt-auto pt-5' : 'mt-5'}
        filas={SEMANA_LARGA.map((nombre, j) => ({
          nombre,
          corto: SEMANA_CORTA[j],
        }))}
        columnas={horas}
        valores={salon?.valores ?? []}
        ahora={salon?.ahora}
        unidad="de las mesas ocupadas"
        vacia="Con las mesas que vayas cobrando, mañana empieza a verse a qué horas se llena"
        etiqueta={`Ocupación del salón por día de la semana y hora, de las ${horas[0]} a las ${horas.at(-1)} horas, promedio ${deCuando}. El pico es el ${SEMANA_LARGA[pico.r]} a las ${horas[pico.c]} horas, con ${pico.v} por ciento de las mesas ocupadas`}
      />
    </Tarjeta>
  )
}

/**
 * El titular es la frase del día (auditoría D4): lo primero que se lee ya dice cómo va, y la tarjeta de
 * venta lo detalla. Al cambiar de día la frase se transforma, no salta.
 */
function Titular({ dia }: { dia: UnDia }) {
  const hoy = dia.id === 'hoy'
  return (
    <h1 className="mt-1.5 max-w-[18ch] text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.04] font-light tracking-[-0.035em] text-balance">
      <span key={dia.id} className="a-cambia">
        {dia.venta > 0 && dia.referencia.venta > 0 ? <Contra dia={dia} /> : dia.venta === 0 ? (hoy ? 'Todavía no hay ventas hoy' : 'Ayer no hubo ventas') : `${hoy ? 'Llevas' : 'Ayer cerró en'} ${mxn0(dia.venta)}`}
      </span>
    </h1>
  )
}

/** «Vas 12.4 % arriba de ayer». */
function Contra({ dia }: { dia: UnDia }) {
  const hoy = dia.id === 'hoy'
  const cambio = dia.venta / dia.referencia.venta - 1
  const igual = Math.abs(cambio) < 0.0005
  const contra = hoy ? 'ayer' : dia.referencia.texto
  return (
    <>
      {hoy ? 'Vas ' : 'Ayer cerró '}
      {igual ? (
        `igual que ${contra}`
      ) : (
        <>
          <span className="font-normal tabular-nums">{`${Math.abs(cambio * 100).toFixed(1)}\u00a0%`}</span> {cambio > 0 ? 'arriba' : 'abajo'}{' '}
          {`de ${contra}`.replace(/^de el /, 'del ')}
        </>
      )}
    </>
  )
}

/** Antes de que llegue, o si no llega: qué pasa y cómo volver a pedirlo. */
function SinElDia({ porque, reintentar }: Pick<VistaDelDia, 'porque' | 'reintentar'>) {
  return (
    <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
      <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.04] font-light tracking-[-0.035em]">El día</h1>
      {porque === undefined ? (
        <p className="mt-3 text-[0.9375rem] text-suave" role="status">
          Trayendo el día…
        </p>
      ) : (
        <p className="mt-3 flex flex-wrap items-center gap-3 text-[0.9375rem] text-alerta" role="status">
          {porque}
          <Boton tono="secundario" talla="chico" onClick={reintentar}>
            Reintentar
          </Boton>
        </p>
      )}
    </Suelta>
  )
}

export default function Dashboard() {
  const [rango, setRango] = useState<'hoy' | 'ayer'>('hoy')
  const { dia: d, abierto, porque, reintentar } = useElDia()
  const aqui = useNegocio().sucursal
  const sucursal = MOTOR ? aqui : NEGOCIO.sucursal
  if (!d) return <SinElDia porque={porque} reintentar={reintentar} />
  const dia = d[rango]
  const { aTiempo } = dia
  return (
    <Heroes>
      <Suelta i={0} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-6 sm:pt-8 sm:pb-8">
        <div>
          <p className="a-etiqueta first-letter:uppercase">
            {[dia.fecha ?? fechaLarga(rango === 'hoy' ? undefined : new Date(Date.now() - 86_400_000)), sucursal].filter(Boolean).join(' · ')}
          </p>
          <Titular dia={dia} />
          {rango === 'hoy' && <PorAtender />}
        </div>
        <div className="flex items-center gap-3">
          {abierto !== null && (
            <Estado tono={abierto ? 'bien' : 'neutro'} talla="grande">
              {abierto ? 'Abierto' : 'Cerrado'}
            </Estado>
          )}
          {!d.nuevo && <Segmentado etiqueta="Día que se muestra" opciones={RANGOS} valor={rango} alCambiar={setRango} />}
        </div>
      </Suelta>

      {d.nuevo ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <Venta dia={d.hoy} d={d} />
          <div className="grid content-start gap-4 lg:col-span-5 lg:row-span-2">
            <MesasAhora hoy />
            <Meta dia={d.hoy} d={d} hueco="" />
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <Venta dia={dia} d={d} />
          <Fichas dia={dia} d={d} />
          <Meta dia={dia} d={d} />
          <ContraAyer vista={dia.id} d={d} />
          <Platillos dia={dia} d={d} />
          <Propinas dia={dia} d={d} />
          <Semana d={d} />
          {aTiempo !== undefined && <Turno dia={dia} aTiempo={aTiempo} tarde={d.tarde} />}
          <MapaSalon d={d} solo={aTiempo === undefined} />
        </div>
      )}
    </Heroes>
  )
}
