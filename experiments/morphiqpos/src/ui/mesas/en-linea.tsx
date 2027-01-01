import { ArrowRight01Icon, Calendar03Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useState, type ReactNode } from 'react'

import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { diaCompleto, enHora, nombreDelDia, numeroDelDia, sumaDias } from '~/reservar/datos/fechas'
import type { DelLibro, Dia } from '~/reservar/datos/tipos'
import { aceptaReserva, arreglaDinero, bloqueaReserva, cancelaReserva, cobraGarantiaDe, comoEsta, cuidaElLibro, desbloquea, hayPorLlegar, noEranEllos, noLlegoReserva, puedeVolver, rechazaReserva, siLlegoReserva, sientaReserva, useEnCamino, useLibroEnLinea, type EnElLibro } from '~/site/libro-en-linea'
import { MOTOR } from '~/site/datos/encendido'
import { verDelLibro } from '~/site/datos/libro-vivo'
import { laMesa } from '~/site/nombres'
import { usePersona } from '~/site/persona'
import { useReservasEnLinea } from '~/site/reservas-en-linea'
import { liberarMesa } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { Hoja } from '../hoja'
import { conPermiso } from './permiso'
import { Sienta } from './sienta-en-linea'

// LO QUE ENTRA EN LÍNEA, EN MESAS. Un renglón en el resumen que dice si algo espera respuesta, y su libro: quién viene, cuántos, si ya
// pagó y si ya ha faltado. Sin la página publicada, Mesas queda como siempre.

const pesos = (c: number) => `$${(c / 100).toLocaleString('es-MX')}`
/** Lo que se regresa al soltarla: también lo que llegó por otro monto. */
export const porRegresar = (r: DelLibro) => r.pagado + (r.revisa?.que === 'otro-monto' ? r.revisa.monto : 0)
const veces = (n: number) => (n === 1 ? '1 vez' : `${n} veces`)
const DIAS = 14
const LIGA = 'min-h-11 cursor-pointer font-medium underline underline-offset-3'

/** Qué pasó con su dinero, y el botón que lo arregla. */
function porArreglar(r: DelLibro): { dice: string; boton: string } | null {
  if (!r.revisa) return null
  const cuanto = pesos(r.revisa.monto)
  if (r.revisa.que === 'no-salio') return { dice: r.estado === 'no-llego' && r.pide.cobro === 'garantia' ? `no se pudo cobrar ${cuanto}` : `no se pudo devolver ${cuanto}`, boton: 'Volver a intentar' }
  if (!r.revisa.monto) return { dice: 'dejó su tarjeta de más', boton: 'Soltar su tarjeta' }
  return { dice: r.revisa.que === 'otro-monto' ? `llegaron ${cuanto} y no era eso` : `hay ${cuanto} por devolver`, boton: `Devolver ${cuanto}` }
}
/** Lo que hay que saber de quien viene, en una frase. */
export function diceDe(r: DelLibro): string {
  return [
    porArreglar(r)?.dice ?? (r.estado === 'por-pagar' ? `falta su pago de ${pesos(r.pide.total)}` : r.devuelto ? `se le devolvieron ${pesos(r.devuelto)}` : r.pagado ? `ya dejó ${pesos(r.pagado)}` : r.garantizada ? 'dejó su tarjeta' : ''),
    r.faltas ? `ha faltado ${veces(r.faltas)}` : r.visitas ? `ha venido ${veces(r.visitas)}` : '',
  ]
    .filter(Boolean)
    .join(', ')
}
const ESTADO: Partial<Record<DelLibro['estado'], string>> = { sentada: 'ya llegó', 'no-llego': 'no llegó', cancelada: 'canceló', rechazada: 'la rechazaste', vencida: 'nadie contestó' }
const RESPUESTAS = { ocasion: 'Celebran', alergias: 'Alergias', nota: 'Nota', correo: 'Correo' } as const

export function EnLinea() {
  const { publicacion } = useReservasEnLinea()
  // Con el motor lo dice el libro: quien atiende el piso no ve la configuración.
  const publicada = MOTOR || publicacion.estado !== 'apagada'
  useEffect(() => void (publicada && cuidaElLibro()), [publicada])
  const completo = usePersona()?.rol === 'duena'
  const l = useLibroEnLinea(completo)
  const [abierto, abre] = useState(false)
  if (!publicada || !l) return null
  const espera = l.contestar.length
  const vienen = l.del(l.hoy).filter((r) => r.estado === 'confirmada').length
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => abre(true)} className="a-fila-toca press -mx-2 mt-3 flex min-h-11 w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-control px-2 text-left text-[0.9375rem] outline-offset-2">
        <span className="flex-1 font-medium">En línea</span>
        <span className={cx('tabular-nums', espera > 0 && 'font-medium')}>{espera ? `${espera} por contestar` : vienen ? `${vienen} hoy` : 'nadie hoy'}</span>
        <Ico icon={ArrowRight01Icon} size={17} className="text-suave" />
      </button>
      <Hoja abierta={abierto} alCerrar={() => abre(false)} lado="derecha" titulo="Reservas en línea">
        <Libro l={l} completo={completo} />
      </Hoja>
    </>
  )
}

/** Cuando el mapa no aparta ninguna. Las de en línea caen en su mesa poco antes de su hora: mientras, no se puede decir que nadie ha reservado. */
export function NingunaApartada() {
  const l = useLibroEnLinea(usePersona()?.rol === 'duena')
  return (
    <p className="mt-3 text-[0.875rem] text-pretty text-suave">
      {l && hayPorLlegar(l.del(l.hoy)) ? 'Ninguna mesa está apartada todavía.' : 'Nadie ha reservado.'} Con «Nueva» se guarda una mesa a nombre de alguien, a su hora.
    </p>
  )
}

function Libro({ l, completo }: { l: EnElLibro; completo: boolean }) {
  const [dia, ponDia] = useState<Dia>(l.hoy)
  const [abierta, ponAbierta] = useState<string | null>(l.contestar[0]?.id ?? null)
  const dias = Array.from({ length: DIAS }, (_, i) => sumaDias(l.hoy, i))
  // Con el motor, los demás días se traen mientras el libro está abierto.
  const sonDias = dias.join()
  useEffect(() => {
    if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) {
      verDelLibro({ dia, dias: sonDias.split(','), bloqueados: completo })
      return () => verDelLibro(null)
    }
  }, [dia, sonDias, completo])
  const falta = l.falta?.(dia)
  const cuenta = l.cuenta(dias)
  const delDia = l.del(dia).filter((r) => r.estado !== 'por-contestar')
  const fila = (r: DelLibro, conDia = false) => <Renglon key={r.id} r={r} l={l} conDia={conDia} completo={completo} abierta={abierta === r.id} alAbrir={() => (momento('opcion'), ponAbierta((x) => (x === r.id ? null : r.id)))} />
  const bloqueados = completo ? l.bloqueados() : []
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-7 pb-4">
      {l.contestar.length > 0 && (
        <section>
          <h3 className="a-etiqueta">Esperan tu respuesta</h3>
          <ul className="mt-1 divide-y divide-raya">{l.contestar.map((r) => fila(r, r.dia !== l.hoy))}</ul>
        </section>
      )}
      {l.revisar.length > 0 && (
        <section>
          <h3 className="a-etiqueta">Dinero por revisar</h3>
          <ul className="mt-1 divide-y divide-raya">{l.revisar.map((r) => fila(r, true))}</ul>
        </section>
      )}
      <section>
        <div className="a-desliza-x -mx-6 flex gap-1 px-6 [scrollbar-width:none] sm:-mx-7 sm:px-7" role="group" aria-label="Día">
          {cuenta.map((d) => (
            <button key={d.dia} type="button" aria-pressed={d.dia === dia} aria-label={`${diaCompleto(d.dia)}, ${d.reservas} ${d.reservas === 1 ? 'reserva' : 'reservas'}`} onClick={() => (momento('opcion'), ponDia(d.dia))} className={cx('press grid h-[4.5rem] w-12 shrink-0 cursor-pointer content-center justify-items-center rounded-control', d.dia === dia ? 'bg-tinta text-papel' : 'text-tinta')}>
              <span className="text-[0.8125rem]">{nombreDelDia(d.dia).slice(0, 3)}</span>
              <span className="text-[1.375rem] leading-none font-light tabular-nums">{numeroDelDia(d.dia)}</span>
              <span aria-hidden className="mt-1.5 h-[3px] rounded-full bg-current" style={{ width: `${Math.min(30, d.personas * 1.5)}px` }} />
            </button>
          ))}
        </div>
        {falta ? <p role="status" className="mt-5 text-[0.9375rem]">{falta === 'no' ? 'No se pudieron traer las reservas de ese día. Se vuelve a intentar solo.' : 'Trayendo las reservas de ese día…'}</p> : delDia.length === 0 ? <p className="mt-5 text-[0.9375rem]">Nadie ha reservado para {dia === l.hoy ? 'hoy' : `el ${nombreDelDia(dia)}`}.</p> : <ul className="mt-3 divide-y divide-raya">{delDia.map((r) => fila(r))}</ul>}
      </section>
      {bloqueados.length > 0 && (
        <section>
          <h3 className="a-etiqueta">No pueden reservar</h3>
          <ul className="mt-1 divide-y divide-raya">
            {bloqueados.map((b) => (
              <li key={b.bloqueo} className="flex min-h-12 items-center justify-between gap-3 text-[0.9375rem]">
                {b.quien || 'Alguien de hace tiempo'}
                <button type="button" className={LIGA} onClick={() => void desbloquea(b.bloqueo)}>
                  Dejar que reserve
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function Renglon({ r, l, conDia, completo, abierta, alAbrir }: { r: DelLibro; l: EnElLibro; conDia: boolean; completo: boolean; abierta: boolean; alAbrir: () => void }) {
  const id = useId()
  const seFue = ['cancelada', 'rechazada', 'vencida', 'no-llego'].includes(r.estado)
  const dice = [ESTADO[r.estado], diceDe(r)].filter(Boolean).join(', ')
  return (
    <li>
      <button type="button" aria-expanded={abierta} aria-controls={id} onClick={alAbrir} className="grid min-h-16 w-full cursor-pointer grid-cols-[4.25rem_1fr_auto] items-center gap-x-3 py-3 text-left">
        <span className={cx('text-[1.5rem] leading-none font-light tracking-[-0.04em] tabular-nums', seFue && 'line-through opacity-65')}>{enHora(r.min)}</span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{r.nombre || 'Datos ya borrados'}</span>
          {(conDia || dice) && <span className={cx('block text-[0.875rem] text-pretty', r.faltas > 0 || r.dinero === 'por-revisar' ? 'text-[var(--a-alerta-texto)]' : 'text-suave')}>{[conDia && `${nombreDelDia(r.dia)} ${numeroDelDia(r.dia)}`, dice].filter(Boolean).join(', ')}</span>}
        </span>
        <span className="text-right text-[0.9375rem] tabular-nums">
          {r.personas}
          <span className="sr-only"> personas</span>
          {r.mesa ? <span className="block text-[0.875rem] text-suave">{/^\d/.test(r.mesa.nombre) ? `mesa ${r.mesa.nombre}` : r.mesa.nombre}</span> : ['por-contestar', 'por-pagar', 'confirmada'].includes(r.estado) && <span className="block text-[0.875rem] text-[var(--a-alerta-texto)]">sin mesa</span>}
        </span>
      </button>
      <div id={id} inert={!abierta} className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: abierta ? '1fr' : '0fr' }}>
        {/* Con aire a los lados: los sellos de las mesas y la sombra de los botones no se cortan al plegarse. */}
        <div className="-mx-4 overflow-hidden px-4">
          <Abierta r={r} l={l} completo={completo} />
        </div>
      </div>
    </li>
  )
}

function Abierta({ r, l, completo }: { r: DelLibro; l: EnElLibro; completo: boolean }) {
  const esHoy = r.dia === l.hoy
  const tarde = r.dia < l.hoy || (esHoy && l.min >= r.min + l.tolerancia)
  const viva = ['por-contestar', 'por-pagar', 'confirmada'].includes(r.estado)
  const arregla = porArreglar(r)
  const va = useEnCamino(r.id)
  return (
    <div className="grid gap-3 pb-5 text-[0.9375rem]">
      {(r.telefono || Object.keys(r.respuestas).length > 0) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {r.telefono && (
            <>
              <dt className={cx('text-suave', completo && 'self-center')}>Teléfono</dt>
              <dd className="tabular-nums">{completo ? <a className="inline-flex min-h-11 items-center underline underline-offset-3" href={`tel:+52${r.telefono}`}>{r.telefono.replace(/(\d{2})(\d{4})(\d{4})/, '$1 $2 $3')}</a> : r.telefono}</dd>
            </>
          )}
          {(Object.keys(RESPUESTAS) as (keyof typeof RESPUESTAS)[]).map(
            (k) =>
              r.respuestas[k] && (
                <div key={k} className="contents">
                  <dt className="text-suave">{RESPUESTAS[k]}</dt>
                  <dd className="text-pretty">{r.respuestas[k]}</dd>
                </div>
              ),
          )}
        </dl>
      )}
      {arregla && (
        <Boton tono={viva ? 'secundario' : 'primario'} className="justify-self-start" onClick={() => void conPermiso({ que: r.revisa!.que === 'no-salio' ? `Volver a intentarlo con ${r.nombre || 'su pago'}` : `${arregla.boton} a ${r.nombre || 'quien pagó'}`, centavos: r.revisa!.monto, hacer: () => arreglaDinero(r.id) })}>
          {arregla.boton}
        </Boton>
      )}
      <Otros viva={viva} r={r} esHoy={esHoy}>
        {r.estado === 'por-contestar' && (
          <>
            <Boton cargando={va} onClick={() => void aceptaReserva(r.id)}>
              Aceptar
            </Boton>
            <Boton tono="secundario" disabled={va} onClick={() => void conPermiso({ que: `Rechazar la reserva de ${r.nombre}`, detalle: SE_DEVUELVE, centavos: r.pagado, hacer: () => rechazaReserva(r.id) })}>
              Rechazar
            </Boton>
          </>
        )}
        {r.estado === 'confirmada' && tarde && (
          <Boton tono="secundario" cargando={va} onClick={() => void noLlegoReserva(r.id)}>
            No llegó
          </Boton>
        )}
        {completo && !arregla && r.estado === 'no-llego' && r.garantizada && r.pide.total > 0 && <Boton onClick={() => void cobraGarantiaDe(r.id)}>Cobrar {pesos(r.pide.total)}</Boton>}
        {r.estado === 'no-llego' && esHoy && !r.enCorte && (
          <Boton tono="secundario" cargando={va} onClick={() => void siLlegoReserva(r.id)}>
            Sí llegó
          </Boton>
        )}
        {r.estado === 'sentada' && esHoy && puedeVolver(r) && (
          <Boton tono="secundario" cargando={va} onClick={() => void noEranEllos(r)}>
            No eran ellos
          </Boton>
        )}
      </Otros>
      {/* A la vista y no en un menú: el vidrio de un menú, dentro de una hoja, enseña lo que hay detrás de ella. */}
      {((viva && r.estado !== 'por-contestar') || (completo && r.telefono)) && (
        <div className="-mt-1 flex flex-wrap gap-x-6">
          {viva && r.estado !== 'por-contestar' && (
            <Cancela que={porRegresar(r) ? `Cancelar y devolver ${pesos(porRegresar(r))}` : 'Cancelar la reserva'} va={va} alHacer={() => void cancela(r)} />
          )}
          {completo && r.telefono && (
            <button type="button" className={LIGA} disabled={va} onClick={() => void bloqueaReserva(r.id)}>
              Que ya no reserve
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Los botones de una que todavía se espera llevan dónde sentarla; los de las demás, no. */
function Otros({ viva, r, esHoy, children }: { viva: boolean; r: DelLibro; esHoy: boolean; children: ReactNode }) {
  return viva ? (
    <Sienta r={r} esHoy={esHoy}>
      {children}
    </Sienta>
  ) : (
    <div className="flex flex-wrap items-center gap-2 empty:hidden">{children}</div>
  )
}

const SE_DEVUELVE = 'Se le devuelve lo que pagó'
const cancela = (r: DelLibro, luego?: () => void) =>
  conPermiso({
    que: `Cancelar la reserva de ${r.nombre}`,
    detalle: SE_DEVUELVE,
    centavos: porRegresar(r),
    hacer: async () => {
      if (await cancelaReserva(r.id)) luego?.()
    },
  })

/** La que cayó en esa mesa del mapa. */
function useSuReserva({ reserva }: Mesa): DelLibro | undefined {
  const l = useLibroEnLinea(false)
  return reserva?.enLinea ? l?.del(l.hoy).find((r) => r.id === reserva.enLinea) : undefined
}
/** Se sentaron en la mesa que esperaba una reserva: si son ellos, se dice aquí y su anticipo entra a esta cuenta. */
export function SonEllos({ mesa }: { mesa: Mesa }) {
  const r = useSuReserva(mesa)
  const va = useEnCamino(r?.id)
  if (r?.estado !== 'confirmada' || comoEsta(mesa, r) !== 'con-gente') return null
  return (
    <div className="mt-6 flex items-center justify-between gap-3 rounded-control bg-hundido px-4 py-3">
      <p className="min-w-0 text-[0.9375rem]">
        La espera <span className="font-medium">{r.nombre}</span>
        <span className="a-etiqueta mt-0.5 block tabular-nums">{[enHora(r.min), r.personas === 1 ? '1 persona' : `${r.personas} personas`, r.pagado && `ya dejó ${pesos(r.pagado)}`].filter(Boolean).join(', ')}</span>
      </p>
      <Boton tono="secundario" talla="chico" className="shrink-0" cargando={va} onClick={() => void sientaReserva(r, mesa.n)}>
        Son ellos
      </Boton>
    </div>
  )
}
/** Cancelar en el mapa la que entró en línea: la cancela en el libro, y se devuelve lo que pagó. No tiene vuelta. */
export function CancelaEnLinea({ mesa, alTerminar }: { mesa: Mesa; alTerminar?: () => void }) {
  const r = useSuReserva(mesa)
  const va = useEnCamino(mesa.reserva?.enLinea)
  const yaNoViene = (detalle: string) => {
    alTerminar?.()
    avisar({ titulo: `Reserva de ${laMesa(mesa.n)} cancelada`, detalle, tono: 'alerta', icono: Calendar03Icon })
  }
  const [segura, toca] = useSegura(() => {
    const { enLinea, nombre, hora } = mesa.reserva ?? {}
    // Con el motor, el libro puede llegar un instante después que la mesa: con lo que ella dice basta.
    if (MOTOR && !r && enLinea) return void cancelaReserva(enLinea).then((ya) => ya && yaNoViene(`${nombre}, ${hora}`))
    // Ya no está en el libro: no hay a quién devolverle, sólo se suelta la mesa.
    if (!r) return void (liberarMesa(mesa.n) && alTerminar?.())
    void cancela(r, () => yaNoViene(porRegresar(r) ? `A ${r.nombre} se le devuelven ${pesos(porRegresar(r))}` : `${r.nombre}, ${enHora(r.min)}`))
  })
  return (
    <Boton tono="fantasma" aria-live="polite" cargando={va} onClick={toca}>
      {!segura ? 'Cancelar reserva' : r && porRegresar(r) ? `Sí, devolver ${pesos(porRegresar(r))}` : 'Sí, cancelarla'}
    </Boton>
  )
}

/** No tiene vuelta: el primer toque pregunta ahí mismo y el segundo lo hace. */
function useSegura(alHacer: () => void): readonly [boolean, () => void] {
  const [segura, ponSegura] = useState(false)
  useEffect(() => {
    if (!segura) return
    const t = setTimeout(() => ponSegura(false), 5000)
    return () => clearTimeout(t)
  }, [segura])
  return [segura, () => (segura ? alHacer() : (momento('atencion'), ponSegura(true)))]
}
function Cancela({ que, va, alHacer }: { que: string; va: boolean; alHacer: () => void }) {
  const [segura, toca] = useSegura(alHacer)
  return (
    <button type="button" aria-live="polite" className={cx(LIGA, segura && 'text-[var(--a-mal-texto)]')} disabled={va} onClick={toca}>
      {va ? 'Un momento…' : segura ? 'Sí, cancelarla' : que}
    </button>
  )
}
