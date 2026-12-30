import { Cancel01Icon, MoneyReceive01Icon, MoneySend01Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { CAMBIO, CONCEPTOS_ENTRADA, CONCEPTOS_SALIDA, METODOS, MOTIVOS_REABRIR, MOTIVOS_TICKET, noPuedeSalir, PROPINAS_PAGADAS, RETIRO } from '~/data/caja'
import { mesaDelPapel } from '~/data/papel'
import { enDinero, mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { nombreDeCaja } from '~/site/cajas'
import { delMotor } from '~/site/datos/caja-del-motor'
import { enCentavos } from '~/site/datos/traducir'
import { cuentaCancelada } from '~/site/frecuentes-cobro'
import { conGerencia } from '~/site/gerencia'
import { personaActual } from '~/site/persona'
import { conLimite, llevaRetirado, pideSalida } from '~/site/reglas-caja'
import { navegar } from '~/site/router'
import { useVentaGuardada } from '~/site/venta-guardada'
import { cajaDe, cancelarTicket, cobroAbierto, deshacerMovimiento, esDeGesto, faltaDevolver, devueltoDelTicket, gestos, mesaConFolio, noAlcanzaParaCancelar, noAlcanzaParaDeshacer, pagosDelTurno, partesPagadas, porDeshacer, reabrirTurno, registrarMovimiento, sesion, ticketsDe, usarCaja, useGesto, useSesion, type NoAlcanza, type Pago, type Ticket } from '~/site/sesion'

import { pedirAutorizacion, quienFirma } from './autorizar'
import { avisar } from './aviso'
import { cx } from './base'
import { LosQueCambian, PieDelCambio, useCambioDeBilletes } from './cobro/cambiar-billetes'
import { Boton, Segmentado } from './controles'
import { EnDuda, revisarYa, useSiPaso } from './en-duda'
import { Teclado, teclear } from './entradas'
import { Estado } from './estado'
import { Hoja } from './hoja'
import { Motivos } from './motivos'
import { Tecleada, vistoDe } from './tecleada'

// La caja, fuera del cobro y del corte: lo que entra y sale del cajón sin ser venta, y los tickets del turno, que se
// pueden cancelar con su porqué y el PIN de gerencia. Abrirla está en routes/piezas/abrir-caja.tsx.

const centavos = (n: number) => Math.round(n * 100) / 100

// ─── Reabrir un corte ───────────────────────────────────────────────────────

/** Un corte hecho sólo lo reabre la dueña: siempre con su PIN, también si es ella, y con su porqué. Contesta si se reabrió. */
export async function reabrirCorte(id: string, motivo: string): Promise<boolean> {
  const { turno, turnoPrevio } = cajaDe(sesion(), id)
  if (turno || !turnoPrevio) return false
  const asunto = { que: `Reabrir ${nombreDeCaja(id)}`, detalle: `El turno que cerró ${turnoPrevio.quien}`, motivo, de: 'administracion' } as const
  // Con el motor, por qué no se pudo se lee en la misma hoja del PIN.
  if (delMotor) {
    const { reabrirCaja } = delMotor
    return conGerencia(asunto, false, () => reabrirCaja(id, motivo))
  }
  const g = await pedirAutorizacion({ ...asunto, siempre: true })
  if (!g) return false
  usarCaja(id)
  reabrirTurno({ motivo, autorizo: g.corto })
  return true
}

/** Por qué se reabre, antes del PIN. */
export function HojaReabrir({ abierta, alCerrar, caja, alReabrir }: { abierta: boolean; alCerrar: () => void; caja: string; alReabrir?: () => void }) {
  const [motivo, setMotivo] = useState<string | null>(null)
  const s = useSesion()
  const gesto = useGesto('reabrirTurno', cajaDe(s, caja).turnoPrevio?.folio ?? '')
  useEffect(() => {
    if (abierta) setMotivo(null)
  }, [abierta])
  const listo = () => {
    alCerrar()
    alReabrir?.()
  }
  const reabrir = async () => {
    if (motivo && (await reabrirCorte(caja, motivo))) listo()
  }
  useSiPaso(gesto, () => abierta && listo())
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={`Reabrir ${nombreDeCaja(caja)}`}
      nota="Para corregir el corte. Queda anotado."
      pie={
        <Boton disabled={!motivo || gesto?.fase === 'nose'} onClick={reabrir}>
          Reabrir · pide administración
        </Boton>
      }
    >
      <Motivos titulo="Por qué" opciones={MOTIVOS_REABRIR} valor={motivo} alElegir={setMotivo} />
      <EnDuda gesto={gesto} que="No sabemos si se reabrió." />
    </Hoja>
  )
}

// ─── Cuando no alcanza ──────────────────────────────────────────────────────

/** Lo que falta en el cajón para poder devolver. Mientras esté, la hoja de movimientos sale lista para meterlo. */
let cambio: number | null = null
const oyentes = new Set<() => void>()
const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => void oyentes.delete(o)
}
function ponerCambio(falta: number | null) {
  cambio = falta
  oyentes.forEach((o) => o())
}
function meterCambio({ hay, sale }: NoAlcanza) {
  ponerCambio(centavos(sale - hay))
  navegar('corte')
}
/** Cuánto falta por devolver y dónde, de una cuenta que se cobró en dos turnos y se canceló sólo en uno: «$300 en Caja 2». Sin `cuanto`, sólo dónde. */
export const diceFaltaDevolver = (faltan: NonNullable<ReturnType<typeof faltaDevolver>>, cuanto = true) =>
  faltan.map(({ caja, monto }) => `${cuanto ? `${enDinero(monto)} ` : ''}${caja === null ? 'de un corte ya hecho' : `en ${nombreDeCaja(caja)}`}`).join(' y ')
export const diceNoAlcanza = ({ caja, hay, sale }: NoAlcanza) => `En ${nombreDeCaja(caja)} hay ${enDinero(hay)}; para devolver ${enDinero(sale)} mete cambio primero.`

/** Lo mismo con el motor: si se puede y si alcanza lo dice el servidor. Quitar una entrada lo autoriza gerencia. */
async function deshacerEnElMotor(id: string) {
  const suyo = delMotor?.corteVivo().suya?.caja.movimientos.find((m) => m.id === id)
  if (!suyo || suyo.deshecho) return avisar({ titulo: 'Ya no se puede deshacer', detalle: 'Ya se había deshecho, o su turno ya se cerró.', tono: 'alerta', icono: Cancel01Icon })
  const monto = suyo.montoCentavos / 100
  try {
    if (!(await conGerencia({ que: monto > 0 ? 'Deshacer una entrada' : 'Deshacer una salida', detalle: suyo.motivo, cifra: -monto }, monto < 0 || personaActual()?.rol === 'duena', () => deshacerMovimiento(id, '')))) return
  } catch (e) {
    if (!esDeGesto(e)) throw e
    return avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta', icono: Cancel01Icon })
  }
  momento('deshacer')
  avisar({ titulo: 'Movimiento deshecho', detalle: `${suyo.motivo} · ${mxn(Math.abs(monto))}`, icono: Undo02Icon })
}

/** «Deshacer» de un movimiento: anota el contrario. El de una entrada baja lo que debe haber, y lo autoriza gerencia. Si no se pudo, dice por qué. */
export async function deshacer(id: string) {
  if (delMotor) return deshacerEnElMotor(id)
  const suyo = porDeshacer(sesion(), id)
  if (!suyo) return avisar({ titulo: 'Ya no se puede deshacer', detalle: 'Ya se había deshecho, o su turno ya se cerró.', tono: 'alerta', icono: Cancel01Icon })
  const { concepto, monto } = suyo.m
  const no = noAlcanzaParaDeshacer(sesion(), id)
  // Desde aquí sólo se le mete cambio a la caja de este aparato.
  if (no) return avisar({ titulo: 'No se deshizo', detalle: diceNoAlcanza(no), tono: 'alerta', icono: Cancel01Icon, ...(no.caja === sesion().aqui && { accion: { texto: 'Meter cambio', alHacer: () => meterCambio(no) } }) })
  const g = monto > 0 ? await pedirAutorizacion({ que: 'Deshacer una entrada', detalle: `${concepto} · ${nombreDeCaja(suyo.caja)}`, cifra: -monto }) : null
  if ((monto > 0 && !g) || !deshacerMovimiento(id, quienFirma(), g?.corto)) return
  avisar({ titulo: 'Movimiento deshecho', detalle: `${concepto} · ${mxn(Math.abs(monto))}`, icono: Undo02Icon })
}

// ─── Entradas y salidas de efectivo ─────────────────────────────────────────

const CLASES = [
  { value: 'salida', label: 'Salida' },
  { value: 'entrada', label: 'Entrada' },
] as const
/** Un billete por otros: sólo con el motor, y si el negocio los anota. */
const CON_BILLETES = [...CLASES, { value: 'billetes', label: 'Billetes' }] as const
type Clase = (typeof CON_BILLETES)[number]['value']

/** Registrar efectivo que sale del cajón (un proveedor, un retiro) o que entra sin ser venta. `enCajon`: lo que debe haber ahora; `null`, a quien está no le toca verlo. `debe`: lo que se le debe al equipo. `porProponer`: lo suyo que se le puede dar sin tocar el fondo. */
export function HojaMovimiento({ abierta: pedida, alCerrar: alSalir, enCajon, debe, porProponer }: { abierta: boolean; alCerrar: () => void; enCajon: number | null; debe: number; porProponer: number }) {
  const s = useSesion()
  const caja = nombreDeCaja(s.aqui)
  const gesto = useGesto('registrarMovimiento', s.turno?.folio ?? '')
  const falta = useSyncExternalStore(suscribir, () => cambio)
  const abierta = pedida || falta !== null
  const alCerrar = () => {
    ponerCambio(null)
    alSalir()
  }
  const [elegida, setClase] = useState<Clase>('salida')
  const seCambian = useVentaGuardada().anotarBilletes && !!delMotor
  const porOtros = useCambioDeBilletes(abierta, alCerrar)
  // Si dejan de anotarse mientras la hoja está abierta, vuelve a lo de siempre.
  const clase = elegida === 'billetes' && !seCambian ? 'salida' : elegida
  const deBilletes = clase === 'billetes'
  const [concepto, setConcepto] = useState<string | null>(null)
  const [escrito, setEscrito] = useState('')
  /** La cantidad la puso la hoja: la primera tecla empieza otra. */
  const [propuesto, setPropuesto] = useState(false)
  const proponer = (cuanto: number | null) => {
    setEscrito(cuanto ? String(cuanto) : '')
    setPropuesto(!!cuanto)
  }
  useEffect(() => {
    if (!abierta) return
    setClase(falta === null ? 'salida' : 'entrada')
    setConcepto(falta === null ? null : CAMBIO)
    proponer(falta)
  }, [abierta, falta])
  useEffect(() => () => ponerCambio(null), [])
  /** Las propinas vienen con las de efectivo que se deben, sin tocar el fondo. Se puede escribir más. */
  const elegir = (c: string) => {
    if (c === concepto) return
    callar()
    setConcepto(c)
    if (escrito && !propuesto) return
    proponer(c === PROPINAS_PAGADAS ? porProponer : null)
  }
  const monto = centavos(Number(escrito || 0))
  const deMas = clase === 'salida' ? noPuedeSalir(concepto ?? '', monto, { hay: enCajon ?? Infinity, debe }) : null
  const sinDeuda = concepto === PROPINAS_PAGADAS && debe === 0
  const lista = monto > 0 && !!concepto && !deMas
  const quedanAdeber = concepto === PROPINAS_PAGADAS ? centavos(debe - monto) : 0
  /** Lo que se decidió en «Cajas»: según para qué es y cuánto, lo autoriza gerencia. */
  const pidePin = lista && clase === 'salida' && pideSalida(concepto, Math.round(monto * 100)) === 'pin'
  const lleva = llevaRetirado()
  /** Por qué lo pide una salida que sola no llegaba al límite. */
  const yaVan = pidePin && conLimite(concepto) && lleva > 0 ? `Ya van ${enDinero(lleva)} en este turno. ` : ''
  /** Se cambia lo que se iba a pedir: el «no» de antes ya no es de esto. */
  const callar = () => gestos.olvidarElNo('registrarMovimiento', s.turno?.folio ?? '')
  const listo = (cual: string, sale: number, boton: HTMLElement | null, detalle: string, id: string | null | undefined) => {
    momento('movimiento', { desde: boton })
    alCerrar()
    avisar({
      titulo: `${sale > 0 ? 'Salida' : 'Entrada'} de ${mxn(Math.abs(sale))}`,
      detalle: `${cual} · ${detalle}`,
      icono: sale > 0 ? MoneySend01Icon : MoneyReceive01Icon,
      ...(id && { accion: { texto: 'Deshacer', alHacer: () => void deshacer(id) } }),
    })
  }
  const enElMotor = async (cual: string, boton: HTMLElement) => {
    const sale = clase === 'salida' ? monto : -monto
    try {
      if (!(await conGerencia({ que: cual, detalle: `${yaVan}${sale > 0 ? 'Sale de' : 'Entra a'} ${caja}`, cifra: -sale }, !pidePin, () => registrarMovimiento(cual, -sale, quienFirma())))) return
    } catch (e) {
      if (!esDeGesto(e)) throw e
      return // Se lee aquí abajo, junto al botón.
    }
    listo(cual, sale, boton, `${quienFirma()}${pidePin ? ' · autorizó gerencia' : ''}`, delMotor?.ultimoMovimiento(-enCentavos(sale), cual)?.id)
  }
  // Lo que pasó ya lo dijo un aviso: aquí sólo se cierra la hoja.
  useSiPaso(gesto, alCerrar)
  const registrar = async (boton: HTMLElement) => {
    if (gesto?.fase === 'nose') return revisarYa()
    if (!lista || !concepto) return
    if (delMotor) return enElMotor(concepto, boton)
    // A la dueña no se le pide nada, pero lo que ella saca queda autorizado: no cuenta para el límite de los demás.
    const g = pidePin || (clase === 'salida' && personaActual()?.rol === 'duena') ? await pedirAutorizacion({ que: concepto, detalle: `${yaVan}Sale de ${caja}`, cifra: -monto }) : null
    if (pidePin && !g) return
    const id = registrarMovimiento(concepto, clase === 'salida' ? -monto : monto, quienFirma(), g?.corto)
    if (id === null) return
    listo(concepto, clase === 'salida' ? monto : -monto, boton, `${quienFirma()}${pidePin && g ? ` · autorizó ${g.corto}` : ''}`, id)
  }
  const enDuda = gesto?.fase === 'nose'
  const noPaso = enDuda || gesto?.fase === 'no'
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Efectivo que entra o sale"
      nota={deBilletes ? 'Un billete por otros: lo que debe haber en el cajón no cambia.' : 'Lo que no es venta: se suma o se resta de lo que debe haber en el cajón.'}
      pie={
        deBilletes ? (
          <PieDelCambio c={porOtros} />
        ) : (
        <>
          <p className={cx('a-etiqueta mr-auto min-w-0 text-pretty', (deMas || noPaso) && 'text-alerta')} role="status">
            {noPaso ? `${enDuda ? 'No sabemos si se anotó. ' : ''}${gesto!.porque}` : sinDeuda ? 'No se deben propinas.' : deMas ? `${deMas}.` : !monto ? 'Escribe cuánto.' : !concepto ? 'Elige el concepto.' : [enCajon !== null && `Queda en el cajón ${mxn(centavos(enCajon + (clase === 'salida' ? -monto : monto)))}${quedanAdeber > 0 ? `; se quedan debiendo ${mxn(quedanAdeber)}` : ''}`, pidePin && `${yaVan}Lo autoriza gerencia con su PIN.`].filter(Boolean).join('. ')}
          </p>
          <Boton disabled={!lista && !enDuda} aria-busy={gesto?.fase === 'enviando' || undefined} onClick={(e) => registrar(e.currentTarget)}>
            {enDuda ? 'Revisar' : `Registrar ${clase}`}
          </Boton>
        </>
        )
      }
    >
      <div className="grid gap-5">
        <Segmentado
          etiqueta="Entrada o salida"
          opciones={seCambian ? CON_BILLETES : CLASES}
          valor={clase}
          alCambiar={(c) => {
            callar()
            setClase(c)
            setConcepto(null)
            if (propuesto) proponer(null)
          }}
          talla="md"
          className="w-fit"
        />
        {deBilletes ? <LosQueCambian c={porOtros} /> : <>
        <div>
          <p className="a-etiqueta">{clase === 'salida' ? 'Sale del cajón' : 'Entra al cajón'}</p>
          <Tecleada texto={vistoDe(escrito || '0')} apagada={escrito === ''} prefijo={clase === 'salida' ? '−$' : '+$'} anuncio={escrito === '' ? 'Sin monto' : `${clase === 'salida' ? 'Sale' : 'Entra'} ${mxn(monto)}`} />
        </div>
        <Motivos key={clase} titulo="Concepto" opciones={clase === 'salida' ? CONCEPTOS_SALIDA : CONCEPTOS_ENTRADA} valor={concepto} alElegir={elegir} />
        <Teclado className="a-teclado-chico" etiqueta={`Monto de la ${clase}`} alPulsar={(t) => {
            callar()
            setPropuesto(false)
            setEscrito((e) => teclear(propuesto ? '' : e, t))
          }} />
        </>}
      </div>
    </Hoja>
  )
}

// ─── Los tickets del turno ──────────────────────────────────────────────────

const COMO: Record<Pago['metodo'], string> = { efectivo: 'en efectivo', tarjeta: 'con tarjeta', transferencia: 'por transferencia' }
const pagado = (pagos: readonly Pago[]) => centavos(pagos.reduce((s, p) => s + p.total + p.propina, 0))

/** Cuánto se devuelve, por dónde y de qué caja, y qué pasa con lo demás de esa cuenta. */
function queSeDevuelve(t: Ticket, caja: string, otras: readonly Pago[], debe: boolean) {
  const [una, ...mas] = t.metodos.map((m) => `${mxn(pagado(t.pagos.filter((p) => p.metodo === m)))} ${COMO[m]}`)
  const cuanto = mas.length ? `${mxn(pagado(t.pagos))}: ${[una, ...mas].join(' y ')}` : una
  const resto = mxn(pagado(otras))
  return [
    `${caja} devuelve ${cuanto}.`,
    debe && (otras.length ? 'La mesa vuelve a deber esa cantidad.' : 'La mesa vuelve a deber la cuenta completa.'),
    otras.length === 1 && `La otra parte, de ${resto}, se cobró en otro turno y no se toca.`,
    otras.length > 1 && `Las otras ${otras.length} partes, de ${resto}, se cobraron en otro turno y no se tocan.`,
    'Queda en el reporte con su motivo.',
  ]
    .filter(Boolean)
    .join(' ')
}

/** `no`: su efectivo ya no está en el cajón. `faltan`: se canceló en otra caja, o sólo en ésta (site/datos/estado.ts). `otras`: las partes de esa cuenta que se cobraron en otro turno. `partes`: en cuántas va, si todavía se está cobrando. */
function FilaTicket({ t, caja, no, faltan, devuelto, otras, partes, abierto, alAbrir }: { t: Ticket; caja: string; no: NoAlcanza | null; faltan?: ReturnType<typeof faltaDevolver>; /** Lo que ya se regresó desde Ventas. */ devuelto: number; otras: readonly Pago[]; partes?: number; abierto: boolean; alAbrir: (folio: string | null) => void }) {
  const [motivo, setMotivo] = useState<(typeof MOTIVOS_TICKET)[number] | null>(null)
  useEffect(() => {
    if (!abierto) setMotivo(null)
  }, [abierto])
  const total = centavos(t.total + t.propina)
  const metodos = t.metodos.map((m) => METODOS[m].nombre).join(' y ')
  const van = t.pagos.length + otras.length
  const cuales = partes ? `van ${van} de ${partes} partes` : otras.length ? `${t.pagos.length} de ${van} partes` : van > 1 ? `${van} partes` : ''
  const cancelar = async (boton: HTMLElement) => {
    if (!motivo) return
    const g = await pedirAutorizacion({ que: `Cancelar el ticket ${t.folio}, ${t.lugar ?? `mesa ${t.mesa}`}`, cifra: -total, motivo })
    if (!g || !cancelarTicket(t.folio, { motivo, quien: quienFirma(), autorizo: g.corto })) return
    cuentaCancelada(t.folio)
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
            {cuales && ` · ${cuales}`}
            {t.cliente && ` · ${t.cliente}`}
          </p>
          {t.cancelado && (
            <Estado tono="alerta" className="mt-1">
              Cancelado · {t.cancelado.motivo} · autorizó {t.cancelado.autorizo}
            </Estado>
          )}
          {faltan && (
            <Estado tono="alerta" className="mt-1">
              Falta devolver {diceFaltaDevolver(faltan)}
            </Estado>
          )}
          {!t.cancelado && devuelto > 0 && (
            <Estado tono="alerta" className="mt-1">
              Se devolvieron {mxn(devuelto)} · lo demás, en Ventas
            </Estado>
          )}
        </div>
        {/* El hueco del botón mide lo mismo en todas las filas (también en las ya canceladas): así los importes
            caen en una sola columna. */}
        <span className="grid w-[8.75rem] flex-none justify-items-end">
          {!t.cancelado && !devuelto && (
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
            <p className={cx('a-etiqueta text-pretty', no && 'text-alerta')}>{no ? diceNoAlcanza(no) : queSeDevuelve(t, caja, otras, partes !== undefined)}</p>
            {no ? (
              <Boton antes={MoneyReceive01Icon} onClick={() => meterCambio(no)} className="justify-self-start">
                Meter cambio
              </Boton>
            ) : (
              <Boton disabled={!motivo} onClick={(e) => cancelar(e.currentTarget)} className="justify-self-start">
                Cancelar el ticket · pide gerencia
              </Boton>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

/** Los tickets cobrados en el turno, del más nuevo al más viejo. Uno se puede cancelar con su porqué y el PIN de gerencia. Con `mesa`, sólo lo que ya pagó esa cuenta, que sigue abierta. */
export function HojaTickets({ abierta, mesa, alCerrar }: { abierta: boolean; mesa?: number; alCerrar: () => void }) {
  const s = useSesion()
  const [abierto, setAbierto] = useState<string | null>(null)
  useEffect(() => {
    if (!abierta) setAbierto(null)
  }, [abierta])
  const tickets = ticketsDe(pagosDelTurno(s)).filter((t) => mesa === undefined || mesaConFolio(s, t.folio) === mesa)
  const deSuCuenta = (t: Ticket) => {
    if (t.cancelado) return { otras: [] }
    const n = mesaConFolio(s, t.folio)
    return { otras: s.pagos.filter((p) => p.folio === t.folio && !p.cancelado && !t.pagos.includes(p)), partes: n === undefined ? undefined : cobroAbierto(s, n)?.partes }
  }
  return (
    <Hoja abierta={abierta} alCerrar={alCerrar} lado="derecha" titulo={mesa === undefined ? 'Tickets del turno' : 'Lo que ya pagó'} nota="Los últimos cobros. Si uno se cobró mal, se cancela aquí y se vuelve a cobrar la mesa.">
      {tickets.length === 0 ? (
        <p className="a-etiqueta py-6 text-pretty">{mesa === undefined ? 'Todavía no se cobra nada en este turno. Cada cobro aparece aquí con su folio.' : partesPagadas(s, mesa).length ? 'Se cobró en otra caja o en otro turno. Se cancela en esa caja, mientras siga abierta.' : 'Ya no hay nada pagado de esta cuenta.'}</p>
      ) : (
        <ul className="divide-y divide-raya">
          {tickets.map((t) => (
            <FilaTicket key={t.id} t={t} caja={nombreDeCaja(s.aqui)} no={t.cancelado ? null : noAlcanzaParaCancelar(s, t.folio)} faltan={faltaDevolver(s, t.folio)} devuelto={devueltoDelTicket(s, t.folio)} {...deSuCuenta(t)} abierto={abierto === t.id} alAbrir={setAbierto} />
          ))}
        </ul>
      )}
    </Hoja>
  )
}
