import { Tick02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { debe, pagosDe, proveedorDe, totalQueSeDebe, type Operacion, type PorPagar as Documento, type Proveedor } from '~/data/almacen'
import { enDinero, mxn, mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { agregarProveedor, cambiarVencimiento, deshacerOperacion, diaDe, guardarProveedor, noSaleDeLaCaja, PROVEEDOR_NUEVO, registrarPago, sigueSuTurno, useAlmacen } from '~/site/almacen'
import { despues } from '~/site/datos/gesto'
import { useSesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx, Ico, vars } from '../base'
import { Continuo } from '../continuo'
import { Boton, Segmentado } from '../controles'
import { NumeroEnSuLugar, TextoEnSuLugar } from '../en-su-lugar'
import { Tarjeta } from '../tarjeta'
import { conMayuscula, queDia } from './dicho'

// POR PAGAR (P22): un calendario con lo que vence. Se tocan las notas que se van a pagar, el total ya está puesto y un botón las
// tacha. Si se paga en efectivo, sale de la caja del turno. Se puede abonar menos: lo que falta sigue ahí. Lo pagado se queda
// tachado hasta el corte: si no era esa nota, ahí mismo se deshace.

const DIA = 86_400_000
const SEMANAS = 5
const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const alDia = (t: number) => new Date(t).setHours(0, 0, 0, 0)
type Forma = 'transferencia' | 'efectivo' | 'tarjeta'
const FORMAS: readonly { value: Forma; label: string }[] = [
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'efectivo', label: 'De la caja' },
  { value: 'tarjeta', label: 'Tarjeta' },
]

const CON_QUE: Record<string, string> = { transferencia: 'por transferencia', efectivo: 'de la caja', tarjeta: 'con tarjeta', de_su_bolsa: 'de su bolsa' }
/** Con qué se pagó y si fue junto con otras notas: deshacerlo las regresa a todas. */
const conQue = (o: Operacion) => `${CON_QUE[o.pagos?.[0]?.forma ?? ''] ?? ''}${(o.abonos?.length ?? 1) > 1 ? `, junto con ${o.abonos!.length - 1} más` : ''}`

const deshacerPago = (o: Operacion) =>
  despues(deshacerOperacion(o.id), (no) => {
    momento(no ? 'error' : 'deshacer')
    if (no) avisar({ titulo: 'Ya no se puede deshacer', detalle: no, tono: 'mal', icono: Undo02Icon })
    else avisar({ titulo: `Se deshizo el pago de ${enDinero((o.total ?? 0) / 100)}`, detalle: `${o.dice}: se vuelve a deber`, icono: Undo02Icon })
  }, () => momento('error'))
const DeshacerPago = ({ o, de }: { o: Operacion; de: string }) => (
  <button type="button" aria-label={`Deshacer el pago de ${de}`} onClick={() => deshacerPago(o)} data-sonido="ninguno" className="press -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
    <Ico icon={Undo02Icon} size={17} />
  </button>
)

/** «10.9»: los miles de un día, con un decimal hasta cien mil. */
const enMiles = (centavos: number) => (centavos / 100_000).toFixed(centavos < 10_000_000 ? 1 : 0).replace('.0', '')
const deQuien = (d: Documento, p: Proveedor | undefined) => p?.nombre ?? d.dice

/** Cinco semanas desde el lunes de ésta. Cada día con lo que vence; tocarlo escoge todo lo de ese día. */
function Calendario({ documentos, elegidos, hoy, alElegir }: { documentos: readonly Documento[]; elegidos: ReadonlySet<string>; hoy: number; alElegir: (ids: readonly string[]) => void }) {
  const lunes = alDia(hoy) - ((new Date(hoy).getDay() + 6) % 7) * DIA
  const mayor = Math.max(1, ...documentos.map((d) => d.debe))
  return (
    <div className="a-vencen" role="group" aria-label="Cuándo vence">
      {LETRAS.map((l, n) => (
        <span key={n} aria-hidden className="a-etiqueta text-center">{l}</span>
      ))}
      {Array.from({ length: SEMANAS * 7 }, (_, n) => {
        // Por fecha y no sumando horas: así no se corre un día cuando cambia el horario.
        const dia = new Date(lunes)
        dia.setDate(dia.getDate() + n)
        const t = dia.getTime()
        // Lo que ya venció cuenta en hoy, y sólo ahí: en su día se sumaría dos veces.
        const suyos = documentos.filter((d) => Math.max(alDia(d.vence), alDia(hoy)) === t)
        const suma = suyos.reduce((s, d) => s + d.debe, 0)
        const esHoy = t === alDia(hoy)
        return (
          <button key={t} type="button" disabled={!suyos.length} aria-pressed={suyos.length > 0 && suyos.every((d) => elegidos.has(d.id))} aria-label={`${conMayuscula(queDia(t, hoy))}${suma ? `, vencen ${mxn0(suma / 100)}` : ''}`} data-hoy={esHoy ? '' : undefined} data-paso={t < alDia(hoy) ? '' : undefined} onClick={() => alElegir(suyos.map((d) => d.id))} className="a-dia press">
            <span className="tabular-nums">{dia.getDate()}</span>
            {suma > 0 && <span className="a-dia-monto tabular-nums" style={vars({ '--tanto': Math.sqrt(suma / mayor) })}>{suma >= 100_000 ? <>{enMiles(suma)} <span>mil</span></> : mxn0(suma / 100)}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Pagar({ de, alPagar }: { de: readonly Documento[]; alPagar: () => void }) {
  const a = useAlmacen()
  const [forma, setForma] = useState<Forma>('transferencia')
  const suma = de.reduce((s, d) => s + d.debe, 0)
  const [menos, setMenos] = useState<number | null>(null)
  const monto = Math.min(menos ?? suma, suma)
  const s = useSesion()
  const noSale = forma === 'efectivo' ? noSaleDeLaCaja(s, monto) : null
  const nombres = [...new Set(de.map((d) => deQuien(d, proveedorDe(a, d.proveedor))))]
  const [va, setVa] = useState(false)
  const paga = () => {
    // Lo que alcanza se abona a lo que vence primero.
    let queda = monto
    const abonos = de.flatMap((d) => {
      const centavos = Math.min(queda, d.debe)
      queda -= centavos
      return centavos > 0 ? [{ id: d.id, centavos }] : []
    })
    setVa(true)
    despues(registrarPago(abonos, { forma, centavos: monto }, nombres.join(' y ')) ?? (false as const), (r) => {
      momento('agregar')
      alPagar()
      avisar({ titulo: `Pagado: ${mxn(monto / 100)}`, detalle: forma === 'efectivo' ? `${nombres.join(' y ')}, salió de la caja` : nombres.join(' y '), icono: Tick02Icon, accion: r.todas.length ? { texto: 'Deshacer', alHacer: () => r.todas.forEach(deshacerPago) } : undefined })
    }, () => setVa(false))
  }
  return (
    <div className="a-pagar grid grid-cols-1 gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[0.9375rem]">{nombres.join(' y ')}</p>
        <NumeroEnSuLugar valor={monto / 100} etiqueta="Cuánto se paga" antes="$" decimales={2} alGuardar={(n) => setMenos(Math.round(n * 100))} className="shrink-0 text-[1.5rem] font-light tracking-[-0.02em] tabular-nums" />
      </div>
      <Segmentado className="a-reparte" etiqueta="Con qué se paga" opciones={FORMAS} valor={forma} alCambiar={setForma} />
      <Continuo className="-mt-4">{noSale && <p key="no" role="status" className="a-etiqueta pt-3 text-alerta">{noSale}</p>}</Continuo>
      <Boton icono={Tick02Icon} disabled={noSale !== null} cargando={va} onClick={paga} data-sonido="ninguno">
        {monto < suma ? `Abonar ${mxn(monto / 100)}` : `Pagar ${mxn(monto / 100)}`}
      </Boton>
    </div>
  )
}

/** Quién surte: qué días pasa y cuánto fía. De ahí salen «Falta comprar» y cuándo vence cada nota. */
function Proveedores() {
  const a = useAlmacen()
  const [abierto, setAbierto] = useState<string | null>(null)
  const dias = (p: Proveedor) => (p.pasa.length ? conMayuscula(p.pasa.map((d) => NOMBRES[d]).join(', ')) : 'Sin día fijo')
  const [va, setVa] = useState(false)
  const nuevo = () => {
    setVa(true)
    despues(agregarProveedor(), (id) => {
      setVa(false)
      setAbierto(id)
      momento('agregar')
    }, () => setVa(false))
  }
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.0625rem] font-medium">Quién surte</h2>
        <Boton tono="secundario" talla="chico" cargando={va} onClick={nuevo}>Otro proveedor</Boton>
      </div>
      <ul className="mt-1 divide-y divide-raya">
        {a.proveedores.map((p) => {
          const deuda = totalQueSeDebe(a, p.id)
          const es = abierto === p.id
          return (
            <li key={p.id}>
              <button type="button" aria-expanded={es} onClick={() => setAbierto(es ? null : p.id)} className="press flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-[0.9375rem] font-medium">{p.nombre}</span>
                  <span className="a-etiqueta block truncate">{dias(p)}</span>
                </span>
                {deuda > 0 && <span className="shrink-0 text-[1.0625rem] font-light tabular-nums">{mxn0(deuda / 100)}</span>}
              </button>
              <Continuo>
                {es && (
                  <div key="proveedor" className="grid grid-cols-1 gap-3 pb-4">
                    <TextoEnSuLugar valor={p.nombre} etiqueta="Nombre del proveedor" largo={40} puede={(t) => t.length >= 3} alFoco={p.nombre.startsWith(PROVEEDOR_NUEVO)} alGuardar={(nombre) => guardarProveedor({ ...p, nombre })} className="text-[0.9375rem]" />
                    <div className="grid grid-cols-2 gap-3 text-[0.9375rem]">
                      <TextoEnSuLugar valor={p.contacto ?? ''} etiqueta="Con quién se habla" pista="Con quién se habla" puede={() => true} alGuardar={(c) => guardarProveedor({ ...p, contacto: c || null })} />
                      <TextoEnSuLugar valor={p.telefono ?? ''} etiqueta="Teléfono" pista="Teléfono" largo={16} puede={() => true} alGuardar={(t) => guardarProveedor({ ...p, telefono: t || null })} />
                    </div>
                    <div role="group" aria-label={`Qué días pasa ${p.nombre}`} className="a-dias-pasa">
                      {[1, 2, 3, 4, 5, 6, 0].map((d, n) => (
                        <button key={d} type="button" aria-label={NOMBRES[d]} aria-pressed={p.pasa.includes(d)} onClick={() => {
                          guardarProveedor({ ...p, pasa: p.pasa.includes(d) ? p.pasa.filter((x) => x !== d) : [...p.pasa, d].sort() })
                          momento('opcion')
                        }} className="a-dia-pasa press">
                          {LETRAS[n]}
                        </button>
                      ))}
                    </div>
                    <div role="group" aria-label={`Cuántos días fía ${p.nombre}`} className="flex flex-wrap gap-2">
                      {[0, 8, 15, 30].map((n) => (
                        <button key={n} type="button" aria-pressed={p.credito === n} onClick={() => guardarProveedor({ ...p, credito: n })} className="a-pestana press cursor-pointer">
                          {n === 0 ? 'Se le paga al recibir' : `Fía ${n} días`}
                        </button>
                      ))}
                      {![0, 8, 15, 30].includes(p.credito) && <span className="a-etiqueta self-center">Hoy fía {p.credito} días</span>}
                    </div>
                  </div>
                )}
              </Continuo>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export function PorPagar() {
  const a = useAlmacen()
  const hoy = diaDe(a)
  const documentos = debe(a)
  const s = useSesion()
  const deEsteTurno = (d: Documento) => pagosDe(a, d.id).filter((o) => sigueSuTurno(s, o))
  const pagadas = a.porPagar.filter((d) => d.debe === 0).flatMap((d) => deEsteTurno(d).slice(0, 1).map((o) => ({ d, o }))).sort((x, y) => y.o.cuando - x.o.cuando)
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set())
  const de = documentos.filter((d) => elegidos.has(d.id))
  const alterna = (ids: readonly string[]) => {
    const todos = ids.every((x) => elegidos.has(x))
    setElegidos(new Set(todos ? [...elegidos].filter((x) => !ids.includes(x)) : [...elegidos, ...ids]))
    momento('opcion')
  }
  const semana = documentos.filter((d) => alDia(d.vence) < alDia(hoy) + 7 * DIA).reduce((s, d) => s + d.debe, 0)
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-7" className="p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <p className="a-etiqueta">Se debe</p>
            <p aria-live="polite" className="text-[clamp(2.5rem,5vw,3.5rem)] leading-none font-light tracking-[-0.04em] tabular-nums">{mxn0(totalQueSeDebe(a) / 100)}</p>
          </div>
          <p className="text-[0.9375rem] tabular-nums">{semana === 0 ? 'Esta semana no vence nada' : `${mxn0(semana / 100)} en los próximos siete días`}</p>
        </div>
        <div className="mt-6"><Calendario documentos={documentos} elegidos={elegidos} hoy={hoy} alElegir={alterna} /></div>
      </Tarjeta>
      <div className="grid grid-cols-1 gap-4 lg:col-span-5">
        <Tarjeta i={2} className="p-5 sm:p-6">
          <h2 className="text-[1.0625rem] font-medium">Qué se paga</h2>
          <Continuo>{documentos.length === 0 && <p key="nada" className="pt-2 text-[0.9375rem] text-suave">No se le debe nada a nadie.</p>}</Continuo>
          <Continuo como="ul" className="mt-1 divide-y divide-raya">
            {documentos.map((d) => {
              const paso = alDia(d.vence) < alDia(hoy)
              const va = elegidos.has(d.id)
              return (
                <li key={d.id} data-va={va ? '' : undefined} className="a-documento">
                  <button type="button" aria-pressed={va} onClick={() => alterna([d.id])} className="press flex min-h-14 w-full cursor-pointer items-center gap-3 text-left">
                    <span aria-hidden className="a-documento-marca">{va && <Ico icon={Tick02Icon} size={14} />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] font-medium">{deQuien(d, proveedorDe(a, d.proveedor))}</span>
                      <span className={cx('a-etiqueta block', paso && 'text-mal')}>{paso ? 'Venció' : 'Vence'} {queDia(d.vence, hoy)}{d.debe < d.total && `, de ${enDinero(d.total / 100)}`}</span>
                    </span>
                    <span className="shrink-0 text-[1.0625rem] font-light tabular-nums">{enDinero(d.debe / 100)}</span>
                  </button>
                  <Continuo>
                  {deEsteTurno(d).map((o) => (
                    <div key={o.id} className="flex items-center gap-3 pl-9">
                      <p className="a-etiqueta min-w-0 flex-1">Abono de {enDinero((o.abonos!.find((x) => x.id === d.id)!.centavos) / 100)}, {conQue(o)}</p>
                      <DeshacerPago o={o} de={deQuien(d, proveedorDe(a, d.proveedor))} />
                    </div>
                  ))}
                  {va && (
                    <div key="mas-dias" className="flex flex-wrap gap-2 pb-3 pl-9">
                      {[7, 15].map((n) => (
                        <Boton key={n} tono="fantasma" talla="chico" onClick={() => {
                          const antes = d.vence
                          const nuevo = alDia(Math.max(d.vence, hoy) + n * DIA)
                          momento('opcion')
                          despues(cambiarVencimiento(d.id, nuevo), () => {
                            avisar({ titulo: `Vence ${n} días después`, detalle: deQuien(d, proveedorDe(a, d.proveedor)), icono: Undo02Icon, accion: { texto: 'Deshacer', alHacer: () => void cambiarVencimiento(d.id, antes, nuevo) } })
                          })
                        }}>
                          Me dio {n} días más
                        </Boton>
                      ))}
                    </div>
                  )}
                  </Continuo>
                </li>
              )
            })}
            {pagadas.map(({ d, o }) => (
              <li key={d.id} data-va="" className="a-documento flex min-h-14 items-center gap-3">
                <span aria-hidden className="a-documento-marca"><Ico icon={Tick02Icon} size={14} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] text-suave line-through">{deQuien(d, proveedorDe(a, d.proveedor))}</span>
                  <span className="a-etiqueta block">Pagada {queDia(o.cuando, hoy)}, {conQue(o)}</span>
                </span>
                <span className="shrink-0 text-[1.0625rem] font-light text-suave tabular-nums line-through">{enDinero(d.total / 100)}</span>
                <DeshacerPago o={o} de={deQuien(d, proveedorDe(a, d.proveedor))} />
              </li>
            ))}
          </Continuo>
          <Continuo className="a-pagar-lugar">{de.length > 0 && <div key="pagar" className="pt-4"><Pagar key={de.map((d) => d.id).join()} de={de} alPagar={() => setElegidos(new Set())} /></div>}</Continuo>
        </Tarjeta>
        <Tarjeta i={3} className="p-5 sm:p-6"><Proveedores /></Tarjeta>
      </div>
    </div>
  )
}
