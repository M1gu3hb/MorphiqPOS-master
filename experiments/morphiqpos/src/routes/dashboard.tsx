import { useState } from 'react'

import { ACUM_AYER, ACUM_HOY, COMANDAS_A_TIEMPO, HORAS_SALON, METAS_TURNO, OCUPACION, SEMANA_CORTA, SEMANA_LARGA } from '~/data/metas'
import { AHORA, COCINA, DIAS, fechaLarga, hora, MESAS, MESEROS, miles, mxn, mxn0, NEGOCIO, PAGOS, PLATILLOS, SALON, SEMANA, type Dia } from '~/data/restaurante'
import { useNegocio } from '~/site/negocio-vivo'
import { cx, vars } from '~/ui/base'
import { Cifra, Matriz, MatrizCuenta } from '~/ui/cifra'
import { Segmentado } from '~/ui/controles'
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

const RANGOS = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
] as const

function barrasDe(dia: Dia): BarraHora[] {
  const ayer = DIAS.ayer.horas
  return dia.horas.map((h, j) => ({
    clave: String(h.hora),
    valor: h.venta,
    antes: dia.id === 'hoy' && !h.pronostico ? ayer[j].venta : undefined,
    pronostico: h.pronostico,
    ahora: h.parcial,
    texto: `${hora(h.hora)} · ${mxn0(h.venta)}${h.pronostico ? ' estimado' : h.parcial ? ' hasta ahora' : ''}`,
  }))
}

function Venta({ dia }: { dia: Dia }) {
  const hoy = dia.id === 'hoy'
  const mejor = dia.horas.filter((h) => !h.pronostico).reduce((a, b) => (b.venta > a.venta ? b : a))
  return (
    <Tarjeta i={1} hueco="g-venta lg:col-span-7 lg:row-span-2" className="flex flex-col p-6 sm:p-8" despega="venta" nombre="la venta del día">
      <h2 className="a-etiqueta">{hoy ? 'Venta de hoy' : 'Venta de ayer'}</h2>
      <Cifra valor={dia.venta} decimales={2} prefijo="$" lectura={mxn(dia.venta)} className="mt-2 text-[clamp(3.25rem,8.4vw,6.75rem)]" />
      {/* Debajo de la cifra, sólo la cifra de apoyo con su rótulo: la comparación ya está en el titular y en «Hoy contra ayer». */}
      <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
        <p className="text-[0.9375rem] text-suave">
          {dia.cierreEstimado ? (
            <>
              Cierre estimado <span className="font-medium text-tinta tabular-nums">{mxn0(dia.cierreEstimado)}</span>
            </>
          ) : (
            <>
              Mejor hora <span className="font-medium text-tinta tabular-nums">{hora(mejor.hora)}</span>
            </>
          )}
        </p>
      </div>
      <GraficaHoras
        className="mt-auto pt-14"
        barras={barrasDe(dia)}
        etiqueta={`Venta por hora de ${dia.nombre.toLowerCase()}, de las 9 a las 22 horas. La mejor hora fue las ${mejor.hora} con ${mxn0(mejor.venta)}`}
      />
      {/* Las dos leyendas comparten sitio: la tarjeta no cambia de alto al pasar de hoy a ayer. */}
      <div className="mt-4 grid text-[0.75rem] text-suave">
        <ul aria-hidden={hoy ? undefined : true} className={cx('col-start-1 row-start-1 flex flex-wrap gap-x-5 gap-y-1.5', !hoy && 'invisible')}>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-1.5 rounded-full bg-tinta" /> Esta hora
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="a-rayado h-2.5 w-1.5 rounded-full shadow-[inset_0_0_0_1px_var(--a-raya)]" style={vars({ '--a-rayado': 'var(--a-tinta-suave)' })} /> Pronóstico
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-3 rounded-full bg-tinta/55" /> Ayer
          </li>
          <li className="ml-auto tabular-nums">Corte {AHORA.texto}</li>
        </ul>
        <ul aria-hidden={hoy ? true : undefined} className={cx('col-start-1 row-start-1 flex flex-wrap gap-x-5 gap-y-1.5', hoy && 'invisible')}>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-1.5 rounded-full bg-tinta" /> Mejor hora
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-1.5 rounded-full bg-[var(--g-tenue)]" /> Otras horas
          </li>
          <li className="ml-auto tabular-nums">Corte 23:10</li>
        </ul>
      </div>
    </Tarjeta>
  )
}

function Fichas({ dia }: { dia: Dia }) {
  const ticket = dia.venta / dia.tickets
  const hoy = dia.id === 'hoy'
  // Siete valores parecidos (de $296 a $333) dibujados desde cero se ven iguales: se dibujan desde una base por debajo
  // del mínimo (el mínimo menos la mitad del rango, redondeado a decenas), así la diferencia se ve y ninguna queda en cero.
  const tickets = [301, 312, 296, 322, 318, dia.ticketPromedioAntes, ticket]
  const menor = Math.min(...tickets)
  const mayor = Math.max(...tickets)
  const base = Math.max(0, Math.floor((menor - (mayor - menor) / 2) / 10) * 10)
  return (
    <div className="grid grid-cols-2 gap-4 lg:col-span-5 lg:row-span-2">
      <FichaLiquida i={2} className="flex flex-col p-5">
        <h2 className="a-etiqueta">Ticket promedio</h2>
        <Cifra valor={ticket} decimales={2} prefijo="$" lectura={mxn(ticket)} className="mt-1.5 text-[clamp(2.25rem,4.4vw,3rem)]" />
        <div className="mt-2.5">
          <Comparacion cambio={ticket / dia.ticketPromedioAntes - 1} />
        </div>
        <Barras
          className="mt-auto pt-5"
          alto={64}
          datos={tickets}
          base={base}
          etiqueta={`Ticket promedio de los últimos siete días, entre ${mxn0(menor)} y ${mxn0(mayor)}; el último, ${mxn(ticket)}`}
        />
      </FichaLiquida>

      <FichaLiquida i={2} solida className="flex flex-col p-5">
        <h2 className="a-etiqueta">Tickets</h2>
        <MatrizCuenta valor={dia.tickets} alto={68} lectura={`${dia.tickets} tickets`} className="mt-4" />
        <p className="mt-auto pt-5 text-[0.8125rem] text-suave">
          <span className="font-medium text-tinta tabular-nums">{miles(dia.comensales)}</span> comensales
          <br />
          <span className="tabular-nums">{(dia.comensales / dia.tickets).toFixed(1)}</span> por ticket
        </p>
      </FichaLiquida>

      <FichaLiquida i={3} className="flex flex-col p-5">
        {/* En la vista de ayer esta ficha sigue siendo de este momento: lo dice a la vista. */}
        <h2 className="a-etiqueta">{hoy ? 'Mesas ahora' : 'Mesas ahora, hoy'}</h2>
        <AnilloMesas
          mesas={MESAS}
          className="mx-auto mt-3 w-[min(100%,9.5rem)]"
          etiqueta={`${SALON.ocupadas} de ${NEGOCIO.mesas} mesas ocupadas; ${SALON.cuenta} pidieron la cuenta, ${SALON.reservadas} reservadas y ${SALON.libres} libres`}
        >
          <Cifra valor={SALON.ocupadas} className="text-[2.5rem]" />
          <p className="a-etiqueta -mt-0.5">de {NEGOCIO.mesas}</p>
        </AnilloMesas>
        <p className="mt-auto flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-4 text-[0.8125rem] text-suave">
          <Estado tono="alerta">{SALON.cuenta} por cobrar</Estado>
          <span className="tabular-nums">{SALON.libres} libres</span>
        </p>
      </FichaLiquida>

      <FichaLiquida i={3} className="flex flex-col p-5">
        <h2 className="a-etiqueta">{hoy ? 'Comanda a mesa' : 'Comanda a mesa, ahora'}</h2>
        {/* Minutos y segundos, cada uno con su unidad. */}
        <p role="img" aria-label={`${COCINA.minutos} minutos ${COCINA.segundos} segundos`} className="mt-4 flex min-w-0 items-end gap-1.5">
          <Matriz texto={String(COCINA.minutos)} alto={52} />
          <span className="a-etiqueta mr-1 pb-0.5">min</span>
          <Matriz texto={String(COCINA.segundos).padStart(2, '0')} alto={52} />
          <span className="a-etiqueta pb-0.5">s</span>
        </p>
        <div className="mt-2.5">
          <Estado tono="bien">Bajo la meta de {COCINA.meta}{'\u00a0'}min</Estado>
        </div>
        {/* La estancia es otra medida: su propio renglón, con su rótulo. */}
        <p className="mt-auto pt-5 text-[0.8125rem] text-suave">
          <span className="block">Estancia promedio</span>
          <span className="font-medium text-tinta tabular-nums">{SALON.estancia}{'\u00a0'}min</span> por mesa
        </p>
      </FichaLiquida>
    </div>
  )
}

function Platillos({ dia }: { dia: Dia }) {
  // Los platillos son los de hoy; para ayer se escalan a los tickets de ese día. La escala es la misma en los dos días:
  // así al cambiar de día las barras suben o bajan de verdad.
  const factor = dia.tickets / DIAS.hoy.tickets
  const max = PLATILLOS[0].vendidos * (DIAS.ayer.tickets / DIAS.hoy.tickets)
  const cantidades = PLATILLOS.map((p) => Math.round(p.vendidos * factor))
  return (
    <Tarjeta i={4} hueco="lg:col-span-5" className="p-6 sm:p-7" despega="platillos" nombre="lo más pedido">
      <h2 className="a-etiqueta">Lo más pedido {dia.id === 'hoy' ? 'hoy' : 'ayer'}</h2>
      <BarrasH
        className="mt-4"
        max={max}
        etiqueta={`Lo más pedido ${dia.id === 'hoy' ? 'hoy' : 'ayer'}: ${PLATILLOS.slice(0, 3)
          .map((p, j) => `${p.nombre}, ${cantidades[j]}`)
          .join('; ')}`}
        filas={PLATILLOS.map((p, j) => ({
          clave: p.nombre,
          nombre: p.nombre,
          detalle: `${p.categoria} · ${mxn0(p.precio)}`,
          valor: p.vendidos * factor,
          texto: <Cifra valor={cantidades[j]} />,
        }))}
      />
    </Tarjeta>
  )
}

const mesasTexto = (n: number) => (n === 1 ? '1 mesa' : `${n} mesas`)

function Propinas({ dia }: { dia: Dia }) {
  // Las propinas por mesero son las de hoy; para ayer se escalan al total de ese día.
  const factor = dia.propinas / DIAS.hoy.propinas
  const max = MESEROS[0].propina * (DIAS.ayer.propinas / DIAS.hoy.propinas)
  return (
    <Tarjeta i={4} hueco="lg:col-span-4" className="p-6 sm:p-7" despega="propinas" nombre="las propinas">
      <h2 className="a-etiqueta">Propinas</h2>
      <Cifra valor={dia.propinas} decimales={2} prefijo="$" lectura={mxn(dia.propinas)} className="mt-1.5 text-[2.5rem]" />
      <p className="a-etiqueta mt-1 tabular-nums">{((dia.propinas / dia.venta) * 100).toFixed(1)} % de la venta</p>
      <GrupoGrafica as="ul" className="mt-5 space-y-3">
        {MESEROS.map((m, j) => (
          <li key={m.nombre} className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-x-3">
            <span aria-hidden className={cx('grid size-9 place-items-center rounded-full text-[0.6875rem] font-semibold', j === 0 ? 'bg-tinta text-papel' : 'bg-hundido text-suave')}>
              {m.iniciales}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[0.875rem] font-medium">{m.nombre}</span>
              <BarraFila className="mt-1.5" valor={(m.propina * factor) / max} j={j * 2} resalta={j === 0} />
            </span>
            <span className="text-right text-[0.875rem] tabular-nums">
              {mxn0(m.propina * factor)}
              <span className="a-etiqueta block">{mesasTexto(m.mesas)}</span>
            </span>
          </li>
        ))}
      </GrupoGrafica>
    </Tarjeta>
  )
}

function Semana() {
  const mejor = SEMANA.reduce((a, b) => (b.venta > a.venta ? b : a))
  const total = SEMANA.reduce((s, d) => s + d.venta, 0)
  return (
    <Tarjeta i={4} hueco="lg:col-span-3" className="flex flex-col p-6 sm:p-7">
      <h2 className="a-etiqueta">Últimos 7 días</h2>
      <p className="mt-1.5 text-[1.5rem] font-light tracking-[-0.03em] tabular-nums">{mxn0(total)}</p>
      <Area
        className="mt-4"
        datos={SEMANA.map((d) => d.venta)}
        textos={SEMANA.map((d, j) => `${j === SEMANA.length - 1 ? 'Hoy' : d.nombre} · ${mxn0(d.venta)}`)}
        marcas={SEMANA.map((d) => d.dia)}
        ancho={220}
        alto={92}
        etiqueta={`Venta de los últimos siete días. El mejor fue el ${mejor.nombre} con ${mxn0(mejor.venta)}; hoy va en ${mxn0(DIAS.hoy.venta)}`}
      />
      <dl className="mt-5 space-y-2 text-[0.8125rem]">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-suave">Mejor día, {mejor.nombre}</dt>
          <dd className="font-medium tabular-nums">{mxn0(mejor.venta)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-suave">Promedio diario</dt>
          <dd className="font-medium tabular-nums">{mxn0(total / SEMANA.length)}</dd>
        </div>
      </dl>
      <h3 className="a-etiqueta mt-auto pt-6">Cómo se pagó la semana</h3>
      <Reparto className="mt-3" partes={PAGOS.map((p) => ({ nombre: p.metodo, parte: p.parte }))} etiqueta={`Formas de pago de la semana: ${PAGOS.map((p) => `${p.metodo.toLowerCase()} ${Math.round(p.parte * 100)} por ciento`).join(', ')}`} />
    </Tarjeta>
  )
}

const pctTexto = (n: number) => `${Math.round(n * 100)}\u00a0%`
/** Las horas del acumulado: «15 h» en el eje y «19:40» cuando el punto cae a media hora. */
const horaAcum = (x: number) => (Number.isInteger(x) ? `${x} h` : `${Math.floor(x)}:${String(Math.round((x % 1) * 60)).padStart(2, '0')}`)

function lecturasMeta(dia: Dia, meta: number) {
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
function Meta({ dia }: { dia: Dia }) {
  // La que puso la dueña en «El negocio».
  const meta = useNegocio().metaDia / 100
  const avance = dia.venta / meta
  const falta = meta - dia.venta
  const hoy = dia.id === 'hoy'
  return (
    <Tarjeta i={3} hueco="lg:col-span-4" className="flex flex-col p-6 sm:p-7">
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
            {lecturasMeta(DIAS.hoy, meta)}
          </div>
        )}
      </div>
    </Tarjeta>
  )
}

/** ¿Voy mejor que ayer? La venta acumulada de hoy contra la de ayer, que se queda de fondo como línea fantasma. */
function ContraAyer({ vista }: { vista: Dia['id'] }) {
  const hoy = DIAS.hoy
  const cambio = hoy.venta / hoy.referencia.venta - 1
  return (
    <Tarjeta i={3} hueco="lg:col-span-8" className="flex flex-col p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="a-etiqueta">{vista === 'hoy' ? 'Hoy contra ayer, lo acumulado' : 'Hoy contra ayer, lo acumulado hasta ahora'}</h2>
          <p className="mt-1 text-[0.8125rem] text-suave tabular-nums">
            A las {AHORA.texto} llevas <span className="font-medium text-tinta">{mxn0(hoy.venta)}</span>; ayer a esta hora, {mxn0(hoy.referencia.venta)}
          </p>
        </div>
        <Comparacion cambio={cambio} contra="ayer a esta hora" talla="grande" />
      </div>
      <LineaAyer
        className="mt-auto pt-8"
        hoy={ACUM_HOY}
        ayer={ACUM_AYER}
        ayerAhora={hoy.referencia.venta}
        ticksX={[9, 12, 15, 18, 21]}
        ticksY={[0, 20000, 40000, 60000]}
        formato={mxn0}
        textoX={horaAcum}
        formatoEje={(v) => `$${v / 1000}k`}
        nombreHoy="Hoy"
        nombreAyer="Ayer"
        etiqueta={`Venta acumulada del día, de las 9 a las 23 horas. Hoy lleva ${mxn0(hoy.venta)} a las ${AHORA.texto}, ${(cambio * 100).toFixed(1)} por ciento más que ayer a esta hora (${mxn0(hoy.referencia.venta)}). Ayer cerró con ${mxn0(DIAS.ayer.venta)}`}
      />
    </Tarjeta>
  )
}

/** ¿Cómo va el turno? Tres metas, cada una un anillo: comensales, ticket promedio y comandas que salen a tiempo. */
function Turno({ dia }: { dia: Dia }) {
  const ticket = dia.venta / dia.tickets
  const aTiempo = COMANDAS_A_TIEMPO[dia.id]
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
      nombre: `Comandas en menos de ${COCINA.meta} min`,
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
          etiqueta={`Metas del turno de ${dia.nombre.toLowerCase()}: ${dia.comensales} comensales de ${METAS_TURNO.comensales}; ticket promedio ${mxn0(ticket)} con meta de ${mxn0(METAS_TURNO.ticket)}; ${pctTexto(aTiempo)} de las comandas en menos de ${COCINA.meta} minutos, con meta de ${pctTexto(METAS_TURNO.aTiempo)}`}
        />
      </div>
    </Tarjeta>
  )
}

/** ¿Cuándo se llena el salón? Ocupación promedio por día y hora; la celda de ahora lleva un anillo. */
function MapaSalon() {
  const hoyIdx = (new Date().getDay() + 6) % 7
  const pico = OCUPACION.flatMap((f, r) => f.map((v, c) => ({ v, r, c }))).reduce((a, b) => (b.v > a.v ? b : a))
  return (
    <Tarjeta i={5} hueco="lg:col-span-7" className="flex flex-col p-6 sm:p-7">
      <h2 className="a-etiqueta">Cuándo se llena el salón</h2>
      <p className="mt-1 text-[0.8125rem] text-suave">Mesas ocupadas, promedio de las últimas 8 semanas</p>
      <MapaCalor
        className="mt-auto pt-5"
        filas={SEMANA_LARGA.map((nombre, j) => ({
          nombre,
          corto: SEMANA_CORTA[j],
        }))}
        columnas={HORAS_SALON}
        valores={OCUPACION}
        ahora={{ fila: hoyIdx, col: HORAS_SALON.indexOf(AHORA.hora) }}
        unidad="de las mesas ocupadas"
        etiqueta={`Ocupación del salón por día de la semana y hora, de las 9 a las 22 horas, promedio de las últimas 8 semanas. El pico es el ${SEMANA_LARGA[pico.r]} a las ${HORAS_SALON[pico.c]} horas, con ${pico.v} por ciento de las mesas ocupadas`}
      />
    </Tarjeta>
  )
}

/**
 * El titular es la frase del día (auditoría D4): lo primero que se lee ya dice cómo va, y la tarjeta de
 * venta lo detalla. Al cambiar de día la frase se transforma, no salta.
 */
function Titular({ dia }: { dia: Dia }) {
  const hoy = dia.id === 'hoy'
  const cambio = dia.venta / dia.referencia.venta - 1
  const igual = Math.abs(cambio) < 0.0005
  const contra = hoy ? 'ayer' : dia.referencia.texto
  return (
    <h1 className="mt-1.5 max-w-[18ch] text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.04] font-light tracking-[-0.035em] text-balance">
      <span key={dia.id} className="a-cambia">
        {hoy ? 'Vas ' : 'Ayer cerró '}
        {igual ? (
          `igual que ${contra}`
        ) : (
          <>
            <span className="font-normal tabular-nums">{`${Math.abs(cambio * 100).toFixed(1)}\u00a0%`}</span> {cambio > 0 ? 'arriba' : 'abajo'}{' '}
            {`de ${contra}`.replace(/^de el /, 'del ')}
          </>
        )}
      </span>
    </h1>
  )
}

export default function Dashboard() {
  const [rango, setRango] = useState<'hoy' | 'ayer'>('hoy')
  const dia = DIAS[rango]
  return (
    <Heroes>
      <Suelta i={0} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-6 sm:pt-8 sm:pb-8">
        <div>
          <p className="a-etiqueta first-letter:uppercase">
            {fechaLarga(rango === 'hoy' ? undefined : new Date(Date.now() - 86_400_000))} · {NEGOCIO.sucursal}
          </p>
          <Titular dia={dia} />
          {rango === 'hoy' && <PorAtender />}
        </div>
        <div className="flex items-center gap-3">
          <Estado tono="bien" talla="grande">
            Abierto
          </Estado>
          <Segmentado etiqueta="Día que se muestra" opciones={RANGOS} valor={rango} alCambiar={setRango} />
        </div>
      </Suelta>

      <div className="grid gap-4 lg:grid-cols-12">
        <Venta dia={dia} />
        <Fichas dia={dia} />
        <Meta dia={dia} />
        <ContraAyer vista={dia.id} />
        <Platillos dia={dia} />
        <Propinas dia={dia} />
        <Semana />
        <Turno dia={dia} />
        <MapaSalon />
      </div>
    </Heroes>
  )
}
