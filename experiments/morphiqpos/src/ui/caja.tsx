import { Cancel01Icon, MoneyReceive01Icon, MoneySend01Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { CONCEPTOS_ENTRADA, CONCEPTOS_SALIDA, METODOS, MOTIVOS_TICKET } from '~/data/caja'
import { mesaDelPapel } from '~/data/papel'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { cancelarTicket, cobroAbierto, mesaConFolio, pagosDelTurno, quitarMovimiento, registrarMovimiento, ticketsDe, useSesion, type Ticket } from '~/site/sesion'

import { pedirAutorizacion, quienFirma } from './autorizar'
import { avisar } from './aviso'
import { cx } from './base'
import { Boton, Segmentado } from './controles'
import { Teclado, teclear } from './entradas'
import { Estado } from './estado'
import { Hoja } from './hoja'
import { Motivos } from './motivos'
import { Tecleada, vistoDe } from './tecleada'

// La caja, fuera del cobro y del corte: lo que entra y sale del cajón sin ser venta, y los tickets del turno, que se
// pueden cancelar con su porqué y el PIN de gerencia. Abrirla está en routes/piezas/abrir-caja.tsx.

const centavos = (n: number) => Math.round(n * 100) / 100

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
          if (quitarMovimiento(id)) avisar({ titulo: 'Movimiento quitado', detalle: `${concepto} · ${mxn(monto)}`, icono: Undo02Icon })
          else avisar({ titulo: 'Ya no se puede quitar', detalle: 'Su turno ya se cerró.', tono: 'alerta', icono: Cancel01Icon })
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

function FilaTicket({ t, partes, abierto, alAbrir }: { t: Ticket; /** Todavía se está cobrando: en cuántas partes. */ partes?: number; abierto: boolean; alAbrir: (folio: string | null) => void }) {
  const [motivo, setMotivo] = useState<(typeof MOTIVOS_TICKET)[number] | null>(null)
  useEffect(() => {
    if (!abierto) setMotivo(null)
  }, [abierto])
  const total = centavos(t.total + t.propina)
  const metodos = t.metodos.map((m) => METODOS[m].nombre).join(' y ')
  const efectivo = centavos(t.pagos.reduce((s, p) => s + (p.metodo === 'efectivo' ? p.total + p.propina : 0), 0))
  const cancelar = async (boton: HTMLElement) => {
    if (!motivo) return
    const g = await pedirAutorizacion({ que: `Cancelar el ticket ${t.folio}, ${t.lugar ?? `mesa ${t.mesa}`}`, cifra: -total, motivo })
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
            <span className="font-medium tabular-nums">{mesaDelPapel(t)}</span>
            <span className={cx('ml-auto text-right tabular-nums', t.cancelado && 'text-suave line-through')}>{mxn(total)}</span>
          </p>
          <p className="a-etiqueta mt-0.5 tabular-nums">
            {t.hora} · {t.folio} · {metodos}
            {partes ? ` · van ${t.pagos.length} de ${partes} partes` : t.pagos.length > 1 && ` · ${t.pagos.length} partes`}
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
              Deja de contar en la venta del turno{efectivo > 0 ? ` y se devuelven ${mxn(efectivo)} en efectivo del cajón` : ''}.{partes ? ' La mesa vuelve a deber la cuenta completa.' : ''} Queda en el reporte con su motivo.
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
  const tickets = ticketsDe(pagosDelTurno(s))
  const partesDe = (folio: string) => {
    const n = mesaConFolio(s, folio)
    return n === undefined ? undefined : cobroAbierto(s, n)?.partes
  }
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} lado="derecha" titulo="Tickets del turno" nota="Los últimos cobros. Si uno se cobró mal, se cancela aquí y se vuelve a cobrar la mesa.">
      {tickets.length === 0 ? (
        <p className="a-etiqueta py-6 text-pretty">Todavía no se cobra nada en este turno. Cada cobro aparece aquí con su folio.</p>
      ) : (
        <ul className="divide-y divide-raya">
          {tickets.map((t) => (
            <FilaTicket key={t.folio} t={t} partes={partesDe(t.folio)} abierto={abierto === t.folio} alAbrir={setAbierto} />
          ))}
        </ul>
      )}
    </Hoja>
  )
}
