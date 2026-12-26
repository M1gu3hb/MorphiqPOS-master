import { Download01Icon } from '@hugeicons/core-free-icons'
import { useMemo, useState } from 'react'

import { barrasDe, CLASES, dejaDe, enCsv, faltanFormas, FORMAS_DESPUES, REPORTES, reporteDe, type ClaseRebaja, type FilaPlatillo, type Periodo, type Reporte } from '~/data/reportes'
import { mxn, mxn0, miles } from '~/data/restaurante'
import { momento } from '~/momentos'
import { bajarTexto } from '~/site/bajar'
import { MOTOR } from '~/site/datos/encendido'
import { reporteDelMotor, type ElReporte } from '~/site/datos/reporte-vivo'
import { mesaEnFrase } from '~/site/nombres'
import { useSesion, type Sesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx } from '../base'
import { Cifra } from '../cifra'
import { Boton, Segmentado } from '../controles'
import { Comparacion } from '../estado'
import { GraficaHoras, Reparto } from '../graficas'
import { BarraFila, BarrasH, GrupoGrafica } from '../graficas2'
import { Tarjeta } from '../tarjeta'

import { DOS_SEMANAS, EntreFechas } from './periodo'

// Reportes: lo que «El día» no alcanza a decir. La semana y el mes, quién vende, qué se vende, cómo se paga y, sobre
// todo, lo que se dejó de cobrar: descuentos, cortesías y cancelaciones con su porqué. Lo de hoy sale del turno
// vivo: lo que el equipo cancele o regale en el POS aparece aquí con quién lo pidió y quién lo autorizó.

const PERIODOS = [
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
  { value: 'libre', label: 'Otro' },
] as const

/** Lo que queda de cada venta después de los insumos: «deja 68 %». */
const dejaEnTexto = (p: FilaPlatillo) => {
  const deja = dejaDe(p)
  return deja === null ? 'sin costo' : `deja ${deja}\u00a0%`
}
/** Un día sin ventas no divide entre cero. */
const entre = (a: number, b: number) => (b ? a / b : 0)
const pct1 = (n: number) => `${(n * 100).toFixed(1)}\u00a0%`

type Suceso = { id: string; hora: string; mesa: number; clase: ClaseRebaja; detalle: string; monto: number; motivo: string; quien: string; autorizo?: string }

/** Lo descontado, regalado o cancelado en este turno, lo más reciente arriba. */
function sucesosDe(s: Sesion): Suceso[] {
  return [...s.rebajas.map((r) => ({ ...r, clase: r.clase as ClaseRebaja })), ...s.cancelaciones.map((c) => ({ ...c, clase: 'cancelacion' as const }))].sort((a, b) => b.hora.localeCompare(a.hora))
}

function Rebajas({ r }: { r: Reporte }) {
  const s = useSesion()
  const hoy = sucesosDe(s)
  const clases = (Object.keys(CLASES) as ClaseRebaja[]).map((clase) => {
    const suyos = r.motivos.filter((m) => m.clase === clase)
    return { clase, suyos, veces: suyos.reduce((t, m) => t + m.veces, 0), monto: suyos.reduce((t, m) => t + m.monto, 0) }
  })
  const total = clases.reduce((t, c) => t + c.monto, 0)
  const max = Math.max(...r.motivos.map((m) => m.monto), 1)
  return (
    <Tarjeta i={4} hueco="lg:col-span-12" className="p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="a-etiqueta">Lo que no se cobró</h2>
        <p className="a-etiqueta tabular-nums">
          {mxn0(total)} · {pct1(entre(total, r.venta))} de la venta
        </p>
      </div>
      <div className="mt-5 grid gap-x-10 gap-y-8 md:grid-cols-3">
        {clases.map(({ clase, suyos, veces, monto }) => (
          <section key={clase} aria-label={CLASES[clase].plural}>
            <h3 className="text-[0.9375rem] font-medium">{CLASES[clase].plural}</h3>
            <Cifra valor={monto} prefijo="$" lectura={mxn0(monto)} className="mt-1 text-[2.25rem]" />
            <p className="a-etiqueta mt-0.5 tabular-nums">
              {veces === 1 ? '1 vez' : `${veces} veces`}
              {veces > 1 && ` · ${mxn0(monto / veces)} cada una`}
            </p>
            <GrupoGrafica as="ul" etiqueta={`${CLASES[clase].plural} por motivo`} className="mt-4 grid gap-3">
              {suyos.map((m, j) => (
                <li key={m.motivo}>
                  <span className="flex items-baseline justify-between gap-3 text-[0.875rem]">
                    <span className="min-w-0 truncate">{m.motivo}</span>
                    <span className="shrink-0 tabular-nums">
                      <span className="text-suave">{m.veces} ·</span> {mxn0(m.monto)}
                    </span>
                  </span>
                  <BarraFila className="mt-1.5" valor={m.monto / max} j={j * 2} resalta={j === 0} />
                </li>
              ))}
            </GrupoGrafica>
          </section>
        ))}
      </div>

      {/* Con el motor, lo de hoy ya viene sumado arriba. */}
      {!MOTOR && <div className="mt-8 border-t border-raya pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="a-etiqueta">Hoy, en este turno</h3>
          {hoy.length > 0 && <p className="a-etiqueta tabular-nums">{mxn(hoy.reduce((t, x) => t + x.monto, 0))}</p>}
        </div>
        {hoy.length === 0 ? (
          <p className="mt-3 max-w-[62ch] text-[0.9375rem] text-pretty text-suave">
            <span className="font-medium text-tinta">Nada todavía.</span> Cuando alguien cancele un platillo, regale una cortesía o aplique un descuento, sale aquí al momento: qué fue, por qué, quién lo pidió y quién lo autorizó.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-raya">
            {hoy.map((x) => (
              <li key={`${x.clase}-${x.id}`} className="grid grid-cols-[3.25rem_1fr_auto] items-baseline gap-x-3 py-3">
                <span className="text-[0.875rem] text-suave tabular-nums">{x.hora}</span>
                <span className="min-w-0">
                  <span className="block text-[0.9375rem] font-medium text-pretty">
                    {CLASES[x.clase].nombre} · {mesaEnFrase(x.mesa)}
                    <span className="font-normal text-suave"> · {x.detalle}</span>
                  </span>
                  <span className="a-etiqueta block text-pretty">
                    {x.motivo} · lo pidió {x.quien}
                    {x.autorizo && x.autorizo !== x.quien ? ` · autorizó ${x.autorizo}` : ''}
                  </span>
                </span>
                <span className="text-[0.9375rem] tabular-nums">−{mxn(x.monto)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>}
    </Tarjeta>
  )
}

const deNada = () => {}
/** El de la demostración se arma aquí, al momento. */
function useReporteAqui(periodo: Periodo, fechas: { desde: string; hasta: string }): ElReporte {
  const r = useMemo(() => (periodo === 'libre' ? reporteDe(fechas.desde, fechas.hasta) : REPORTES[periodo]), [periodo, fechas])
  return { r, reintentar: deNada }
}
const useReporte = reporteDelMotor ? reporteDelMotor.useReporte : useReporteAqui

export function Reportes() {
  const [periodo, setPeriodo] = useState<Periodo>('semana')
  const [fechas, setFechas] = useState(DOS_SEMANAS)
  const { r, porque, reintentar } = useReporte(periodo, fechas)
  const cuales = <Segmentado etiqueta="Periodo del reporte" opciones={PERIODOS} valor={periodo} alCambiar={setPeriodo} talla="md" />
  const noLlega = porque !== undefined && (
    <p className="mt-3 flex flex-wrap items-center gap-3 text-[0.9375rem] text-alerta" role="status">
      {porque}
      <Boton tono="secundario" talla="chico" onClick={reintentar}>
        Reintentar
      </Boton>
    </p>
  )
  if (!r)
    return (
      <Tarjeta i={1} className="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <h2 className="a-etiqueta pt-2">{porque === undefined ? 'Trayendo el reporte…' : 'No se ve el reporte'}</h2>
          {cuales}
        </div>
        {noLlega}
      </Tarjeta>
    )
  const barras = barrasDe(r)
  const exportar = () => {
    const nombre = `Ventas ${periodo === 'libre' ? (fechas.desde === fechas.hasta ? fechas.desde : `${fechas.desde} a ${fechas.hasta}`) : r.nombre.toLowerCase()}.csv`
    bajarTexto(enCsv(r), nombre)
    momento('opcion')
    avisar({ titulo: 'Listo, se bajó', detalle: `${nombre}. Se abre en Excel.`, icono: Download01Icon })
  }
  const mejor = r.dias.reduce((a, b) => (b.venta > a.venta ? b : a))
  const maxMesero = Math.max(...r.meseros.map((m) => m.venta), 1)
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-8" className="flex flex-col p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <h2 className="a-etiqueta pt-2">Venta {r.cuando}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {cuales}
            <Boton tono="secundario" talla="chico" antes={Download01Icon} onClick={exportar}>
              <span className="max-sm:sr-only">Exportar</span>
            </Boton>
          </div>
        </div>
        <EntreFechas abierto={periodo === 'libre'} fechas={fechas} alCambiar={setFechas} />
        {noLlega}
        <Cifra valor={r.venta} decimales={2} prefijo="$" lectura={mxn(r.venta)} className="mt-1 text-[clamp(2.75rem,6.4vw,5rem)]" />
        <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-2">
          {r.antes > 0 && <Comparacion cambio={r.venta / r.antes - 1} contra={r.contra} talla="grande" />}
          <p className="text-[0.9375rem] text-suave">
            Mejor día <span className="font-medium text-tinta">{mejor.nombre.toLowerCase()}</span>, <span className="tabular-nums">{mxn0(mejor.venta)}</span>
          </p>
        </div>
        <GraficaHoras
          className="mt-auto pt-12"
          alto={148}
          paso={barras === r.dias ? 'día por día' : 'semana por semana'}
          rotulo="Hoy"
          barras={barras.map((d) => ({ clave: d.clave, valor: d.venta, antes: d.antes, ahora: d.hoy, texto: `${d.nombre} · ${mxn0(d.venta)}${d.hoy ? ' hasta ahora' : ''}` }))}
          etiqueta={`Venta ${barras === r.dias ? 'por día' : 'por semana'} ${r.cuando}. El mejor día fue ${mejor.nombre.toLowerCase()} con ${mxn0(mejor.venta)}`}
        />
        <p className="mt-3 flex items-center gap-1.5 text-[0.75rem] text-suave">
          <span aria-hidden className="h-0.5 w-3 rounded-full bg-tinta/55" /> El mismo día {r.contra.replace(/^el /, 'del ').replace(/^la /, 'de la ')}
        </p>
      </Tarjeta>

      <Tarjeta i={2} hueco="lg:col-span-4" className="p-6 sm:p-7">
        <h2 className="a-etiqueta">Cómo se pagó</h2>
        {faltanFormas(r) ? (
          <p className="mt-4 text-[0.9375rem] text-suave">{FORMAS_DESPUES}.</p>
        ) : (
          <>
            {/* Sin leyenda: las filas de abajo ya dicen cada forma de pago, con su parte junto a la cifra. */}
            <Reparto className="mt-4" leyenda={false} partes={r.metodos.map((m) => ({ nombre: m.metodo, parte: m.parte }))} etiqueta={`Formas de pago ${r.cuando}: ${r.metodos.map((m) => `${m.metodo.toLowerCase()} ${Math.round(m.parte * 100)} por ciento`).join(', ')}`} />
            <dl className="mt-5 divide-y divide-raya">
              {r.metodos.map((m) => (
                <div key={m.metodo} className="flex items-baseline justify-between gap-3 py-2.5 text-[0.9375rem]">
                  <dt>{m.metodo}</dt>
                  <dd className="tabular-nums">
                    <span className="text-suave">{Math.round(m.parte * 100)}{'\u00a0'}%</span> <span className="font-medium">{mxn0(m.monto)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-raya pt-5">
          <div>
            <dt className="a-etiqueta">Tickets</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{miles(r.tickets)}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Ticket promedio</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn(entre(r.venta, r.tickets))}</dd>
          </div>
          {r.comensales !== undefined && <><div>
            <dt className="a-etiqueta">Comensales</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{miles(r.comensales)}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Por comensal</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn0(entre(r.venta, r.comensales))}</dd>
          </div></>}
        </dl>
      </Tarjeta>

      <Tarjeta i={3} hueco="lg:col-span-6 self-start" className="p-6 sm:p-7">
        <h2 className="a-etiqueta">Por mesero</h2>
        <GrupoGrafica as="ol" etiqueta={`Venta por mesero ${r.cuando}`} className="mt-4 grid gap-4">
          {r.meseros.map((m, j) => (
            <li key={m.nombre} className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-x-3">
              <span aria-hidden className={cx('grid size-9 place-items-center rounded-full text-[0.6875rem] font-semibold', j === 0 ? 'bg-tinta text-papel' : 'bg-hundido text-suave')}>
                {m.iniciales}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[0.9375rem] font-medium">{m.nombre}</span>
                <BarraFila className="mt-1.5" valor={m.venta / maxMesero} j={j * 2} resalta={j === 0} />
                {/* Cada fragmento entero en su renglón; el «·» viaja con el que sigue, no se queda colgando. */}
                <span className="a-etiqueta mt-1.5 block tabular-nums">
                  <span className="whitespace-nowrap">{m.mesas === 1 ? '1 mesa' : `${m.mesas} mesas`}</span>{' '}
                  {m.mesas > 0 && <span className="whitespace-nowrap">· {mxn0(m.venta / m.mesas)} por mesa</span>}{' '}
                  <span className="whitespace-nowrap">· {mxn0(m.propina)} de propina</span>
                </span>
              </span>
              <span className="self-start text-right text-[1.125rem] font-light tracking-[-0.02em] tabular-nums">{mxn0(m.venta)}</span>
            </li>
          ))}
        </GrupoGrafica>
      </Tarjeta>

      <Tarjeta i={3} hueco="lg:col-span-6 self-start" className="p-6 sm:p-7">
        <h2 className="a-etiqueta">Por platillo</h2>
        <BarrasH
          className="mt-4"
          etiqueta={`Lo más vendido ${r.cuando}: ${r.platillos
            .slice(0, 3)
            .map((p) => `${p.nombre}, ${p.unidades}`)
            .join('; ')}`}
          filas={r.platillos.slice(0, 6).map((p) => ({ clave: p.nombre, nombre: p.nombre, detalle: `${p.categoria} · ${mxn0(p.venta)} · ${dejaEnTexto(p)}`, valor: p.unidades, texto: miles(p.unidades) }))}
        />
        <h3 className="a-etiqueta mt-6 border-t border-raya pt-5">Lo que menos sale</h3>
        <ul className="mt-2 grid gap-1.5">
          {r.lentos.map((p) => (
            <li key={p.nombre} className="flex items-baseline justify-between gap-3 text-[0.875rem]">
              <span className="min-w-0 truncate">{p.nombre}</span>
              <span className="shrink-0 text-suave tabular-nums">
                {p.unidades === 1 ? '1 vez' : `${p.unidades} veces`} · {dejaEnTexto(p)}
              </span>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <Rebajas r={r} />
    </div>
  )
}
