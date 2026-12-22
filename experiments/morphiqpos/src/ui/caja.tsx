import { ArrowRight01Icon, Cancel01Icon, MoneyReceive01Icon, MoneySend01Icon, SquareUnlock02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { CONCEPTOS_ENTRADA, CONCEPTOS_SALIDA, METODOS, MOTIVOS_TICKET, TURNO } from '~/data/caja'
import { horaDelTurno, mxn, mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { usePersona } from '~/site/persona'
import { abrirTurno, cancelarTicket, quitarMovimiento, reabrirTurno, registrarMovimiento, ticketsDe, useSesion, type Ticket } from '~/site/sesion'

import { pedirAutorizacion, quienFirma } from './autorizar'
import { avisar } from './aviso'
import { cx, Ico } from './base'
import { Boton, BotonLiquido, Segmentado } from './controles'
import { Teclado, teclear } from './entradas'
import { Estado } from './estado'
import { Hoja } from './hoja'
import { Motivos } from './motivos'
import { Suelta, Tarjeta } from './tarjeta'
import { Tecleada, vistoDe } from './tecleada'

// La caja, fuera del cobro y del corte: abrirla (sin turno abierto no se cobra), lo que entra y sale del cajón sin
// ser venta, y los tickets del turno, que se pueden cancelar con su porqué y el PIN de gerencia.

const centavos = (n: number) => Math.round(n * 100) / 100

// ─── Abrir la caja ──────────────────────────────────────────────────────────

/**
 * La caja está cerrada: lo que se ve en Cobrar y en Corte hasta abrir el turno. Se cuenta el fondo (el efectivo con
 * que se empieza) y se abre; contra ese fondo se compara el corte al cerrar. La abre caja o la dueña; si la abre
 * alguien más, gerencia lo autoriza.
 */
export function CajaCerrada({ donde }: { donde: 'cobrar' | 'corte' }) {
  const s = useSesion()
  const persona = usePersona()
  const [escrito, setEscrito] = useState('')
  const fondo = centavos(Number(escrito || 0))
  const sinContar = escrito === ''
  const dif = centavos(fondo - s.fondoDejado)
  const puede = persona?.rol === 'caja' || persona?.rol === 'duena'
  const quien = persona?.nombre ?? TURNO.cajera

  const abrir = async (boton: HTMLElement) => {
    if (!puede && !(await pedirAutorizacion({ que: 'Abrir la caja', cifra: fondo, detalle: 'Fondo con el que empieza el turno' }))) return
    momento('turnoAbierto', { desde: boton })
    abrirTurno(fondo, quien)
    avisar({ titulo: 'Caja abierta', detalle: `Fondo ${mxn(fondo)} · ${persona?.corto ?? 'Caja'} · ${horaDelTurno()}`, icono: SquareUnlock02Icon })
  }

  return (
    <div className="grid grid-cols-1 items-start gap-x-4 gap-y-4 pt-4 lg:grid-cols-12">
      <Suelta i={0} className="min-w-0 lg:col-span-7 lg:pt-4">
        <p className="a-etiqueta">
          {donde === 'cobrar' ? 'Cobrar' : 'Corte de caja'} · {TURNO.caja}
        </p>
        <h1 tabIndex={-1} className="mt-1.5 rounded-control text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em] text-balance outline-offset-4">
          La caja está cerrada
        </h1>
        <p className="mt-3 max-w-[46ch] text-[0.9375rem] text-pretty text-suave">
          Para cobrar se abre el turno. Cuenta el efectivo con el que empiezas: ese es el <span className="font-medium text-tinta">fondo</span>, y contra él se compara el cajón al hacer el corte.
        </p>
        <div className="pt-6 lg:pt-10">
          <p className="a-etiqueta">Fondo con el que abres</p>
          <p className="sr-only" role="status">
            {sinContar ? 'Sin contar' : `Fondo ${mxn(fondo)}`}
          </p>
          <Tecleada texto={vistoDe(escrito || '0')} apagada={sinContar} className="-my-[0.05em] text-[clamp(4rem,9.6vw,8.5rem)]" />
          <p className="mt-1 flex min-h-[1.5rem] flex-wrap items-center gap-x-3 gap-y-1 text-[0.9375rem] text-suave">
            {sinContar ? (
              <span>
                El último corte dejó <span className="font-medium text-tinta tabular-nums">{mxn(s.fondoDejado)}</span> en el cajón.
              </span>
            ) : (
              <Estado key={dif === 0 ? 'cuadra' : dif < 0 ? 'falta' : 'sobra'} tono={dif === 0 ? 'bien' : 'alerta'} talla="grande">
                {dif === 0 ? 'Es lo que dejó el último corte' : `${dif < 0 ? 'Faltan' : 'Sobran'} ${mxn(Math.abs(dif))} contra lo que se dejó`}
              </Estado>
            )}
          </p>
        </div>
        {s.turnoPrevio && (
          <p className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] text-suave">
            El turno de {s.turnoPrevio.quien.split(' ')[0]} ya se cerró.
            <Boton tono="fantasma" talla="chico" antes={Undo02Icon} onClick={reabrirTurno}>
              Reabrirlo
            </Boton>
          </p>
        )}
      </Suelta>

      <Tarjeta i={1} hueco="lg:sticky lg:top-4 lg:col-span-5 lg:col-start-8" className="flex flex-col p-5 sm:p-6">
        <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">Cuenta el fondo</h2>
        <p className="a-etiqueta mt-1">Billetes y monedas que hay en el cajón antes de la primera venta.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[s.fondoDejado, ...[1000, 2000, 3000].filter((v) => v !== s.fondoDejado)].slice(0, 3).map((v, i) => (
            <button key={v} type="button" aria-pressed={!sinContar && fondo === v} className={cx('a-pestana', (sinContar || fondo !== v) && 'a-hundido')} onClick={() => setEscrito(String(v))}>
              {mxn0(v)}
              {i === 0 && <span className={cx('font-normal', !sinContar && fondo === v ? 'opacity-80' : 'text-suave')}>lo que se dejó</span>}
            </button>
          ))}
        </div>
        <Teclado className="mt-4" etiqueta="Fondo de caja" alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
        <BotonLiquido icono={ArrowRight01Icon} disabled={sinContar} onClick={(e) => abrir(e.currentTarget)} className="mt-4 w-full">
          {puede ? 'Abrir caja' : 'Abrir con PIN de gerencia'} {!sinContar && <span className="font-normal tabular-nums opacity-80">· {mxn(fondo)}</span>}
        </BotonLiquido>
        <p className="a-etiqueta mt-3 text-center text-pretty">{sinContar ? 'Cuenta el fondo para poder abrir.' : `Abre ${quien} · ${horaDelTurno()}`}</p>
      </Tarjeta>
    </div>
  )
}

// ─── Entradas y salidas de efectivo ─────────────────────────────────────────

const CLASES = [
  { value: 'salida', label: 'Salida' },
  { value: 'entrada', label: 'Entrada' },
] as const
type Clase = (typeof CLASES)[number]['value']

/** Registrar efectivo que sale del cajón (un proveedor, un retiro) o que entra sin ser venta. `enCajon`: lo que debe haber ahora. */
export function HojaMovimiento({ abierta, alCerrar, enCajon }: { abierta: boolean; alCerrar: () => void; enCajon: number }) {
  const [clase, setClase] = useState<Clase>('salida')
  const [concepto, setConcepto] = useState<string | null>(null)
  const [escrito, setEscrito] = useState('')
  useEffect(() => {
    if (!abierta) return
    setClase('salida')
    setConcepto(null)
    setEscrito('')
  }, [abierta])
  const monto = centavos(Number(escrito || 0))
  const deMas = clase === 'salida' && monto > enCajon + 0.004
  const lista = monto > 0 && !!concepto && !deMas
  const registrar = (boton: HTMLElement) => {
    if (!lista || !concepto) return
    const id = registrarMovimiento(concepto, clase === 'salida' ? -monto : monto, quienFirma())
    momento('movimiento', { desde: boton })
    alCerrar()
    avisar({
      titulo: `${clase === 'salida' ? 'Salida' : 'Entrada'} de ${mxn(monto)}`,
      detalle: `${concepto} · ${quienFirma()}`,
      icono: clase === 'salida' ? MoneySend01Icon : MoneyReceive01Icon,
      accion: {
        texto: 'Deshacer',
        alHacer: () => {
          quitarMovimiento(id)
          avisar({ titulo: 'Movimiento quitado', detalle: `${concepto} · ${mxn(monto)}`, icono: Undo02Icon })
        },
      },
    })
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Efectivo que entra o sale"
      nota="Lo que no es venta: se suma o se resta de lo que debe haber en el cajón."
      pie={
        <>
          <p className={cx('a-etiqueta mr-auto min-w-0 text-pretty', deMas && 'text-alerta')} role="status">
            {deMas ? `En el cajón debe haber ${mxn(enCajon)}` : !monto ? 'Escribe cuánto.' : !concepto ? 'Elige el concepto.' : `Queda en el cajón ${mxn(centavos(enCajon + (clase === 'salida' ? -monto : monto)))}`}
          </p>
          <Boton disabled={!lista} onClick={(e) => registrar(e.currentTarget)}>
            Registrar {clase}
          </Boton>
        </>
      }
    >
      <div className="grid gap-5">
        <Segmentado
          etiqueta="Entrada o salida"
          opciones={CLASES}
          valor={clase}
          alCambiar={(c) => {
            setClase(c)
            setConcepto(null)
          }}
          talla="md"
          className="w-fit"
        />
        <div>
          <p className="a-etiqueta">{clase === 'salida' ? 'Sale del cajón' : 'Entra al cajón'}</p>
          <Tecleada texto={vistoDe(escrito || '0')} apagada={escrito === ''} prefijo={clase === 'salida' ? '−$' : '+$'} anuncio={escrito === '' ? 'Sin monto' : `${clase === 'salida' ? 'Sale' : 'Entra'} ${mxn(monto)}`} />
        </div>
        <Motivos key={clase} titulo="Concepto" opciones={clase === 'salida' ? CONCEPTOS_SALIDA : CONCEPTOS_ENTRADA} valor={concepto} alElegir={setConcepto} />
        <Teclado className="a-teclado-chico" etiqueta={`Monto de la ${clase}`} alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
      </div>
    </Hoja>
  )
}

// ─── Los tickets del turno ──────────────────────────────────────────────────

function FilaTicket({ t, abierto, alAbrir }: { t: Ticket; abierto: boolean; alAbrir: (folio: string | null) => void }) {
  const [motivo, setMotivo] = useState<(typeof MOTIVOS_TICKET)[number] | null>(null)
  useEffect(() => {
    if (!abierto) setMotivo(null)
  }, [abierto])
  const total = centavos(t.total + t.propina)
  const metodos = t.metodos.map((m) => METODOS[m].nombre).join(' y ')
  const efectivo = centavos(t.pagos.reduce((s, p) => s + (p.metodo === 'efectivo' ? p.total + p.propina : 0), 0))
  const cancelar = async (boton: HTMLElement) => {
    if (!motivo) return
    const g = await pedirAutorizacion({ que: `Cancelar el ticket ${t.folio}, mesa ${t.mesa}`, cifra: -total, motivo })
    if (!g) return
    cancelarTicket(t.folio, { motivo, quien: quienFirma(), autorizo: g.corto })
    momento('cancelado', { desde: boton })
    alAbrir(null)
    avisar({ titulo: `Ticket ${t.folio} cancelado`, detalle: `${motivo} · autorizó ${g.corto}`, tono: 'alerta', icono: Cancel01Icon })
  }
  return (
    <li className="a-ticket-fila" data-abierto={abierto ? '' : undefined} data-cancelado={t.cancelado ? '' : undefined}>
      <div className="flex items-center gap-3 py-3.5">
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-x-3 text-[0.9375rem]">
            <span className="font-medium tabular-nums">Mesa {t.mesa}</span>
            <span className={cx('ml-auto text-right tabular-nums', t.cancelado && 'text-suave line-through')}>{mxn(total)}</span>
          </p>
          <p className="a-etiqueta mt-0.5 tabular-nums">
            {t.hora} · {t.folio} · {metodos}
            {t.pagos.length > 1 && ` · ${t.pagos.length} partes`}
            {t.cliente && ` · ${t.cliente}`}
          </p>
          {t.cancelado && (
            <Estado tono="alerta" className="mt-1">
              Cancelado · {t.cancelado.motivo} · autorizó {t.cancelado.autorizo}
            </Estado>
          )}
        </div>
        {/* El hueco del botón mide lo mismo en todas las filas (también en las ya canceladas): así los importes
            caen en una sola columna. */}
        <span className="grid w-[8.75rem] flex-none justify-items-end">
          {!t.cancelado && (
            <Boton tono="fantasma" talla="chico" aria-expanded={abierto} onClick={() => alAbrir(abierto ? null : t.folio)}>
              {abierto ? 'No cancelar' : 'Cancelar ticket'}
            </Boton>
          )}
        </span>
      </div>
      {/* Cancelar se abre en la misma fila: el ticket no se pierde de vista mientras se dice por qué. */}
      <div className="a-dobla" inert={!abierto}>
        <div>
          <div className="grid gap-4 pb-5">
            <Motivos titulo="¿Por qué se cancela?" opciones={MOTIVOS_TICKET} valor={motivo} alElegir={setMotivo} />
            <p className="a-etiqueta text-pretty">
              Deja de contar en la venta del turno{efectivo > 0 ? ` y se devuelven ${mxn(efectivo)} en efectivo del cajón` : ''}. Queda en el reporte con su motivo.
            </p>
            <Boton disabled={!motivo} onClick={(e) => cancelar(e.currentTarget)} className="justify-self-start">
              Cancelar el ticket · pide gerencia
            </Boton>
          </div>
        </div>
      </div>
    </li>
  )
}

/** Los tickets cobrados en el turno, del más nuevo al más viejo. Uno se puede cancelar con su porqué y el PIN de gerencia. */
export function HojaTickets({ abierta, alCerrar }: { abierta: boolean; alCerrar: () => void }) {
  const s = useSesion()
  const [abierto, setAbierto] = useState<string | null>(null)
  useEffect(() => {
    if (!abierta) setAbierto(null)
  }, [abierta])
  const tickets = ticketsDe(s, (s.turno ?? s.turnoPrevio)?.desde ?? 0)
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} lado="derecha" titulo="Tickets del turno" nota="Los últimos cobros. Si uno se cobró mal, se cancela aquí y se vuelve a cobrar la mesa.">
      {tickets.length === 0 ? (
        <p className="a-etiqueta py-6 text-pretty">Todavía no se cobra nada en este turno. Cada cobro aparece aquí con su folio.</p>
      ) : (
        <ul className="divide-y divide-raya">
          {tickets.map((t) => (
            <FilaTicket key={t.folio} t={t} abierto={abierto === t.folio} alAbrir={setAbierto} />
          ))}
        </ul>
      )}
    </Hoja>
  )
}
