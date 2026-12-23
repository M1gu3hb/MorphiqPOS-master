import { ArrowDown01Icon, ArrowRight01Icon, Invoice01Icon, MoneySend01Icon, PrinterIcon, Refresh01Icon, SquareLock02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { CIFRAS_EJEMPLO, CONTEO_INICIAL, DENOMINACIONES, METODOS, nombreDe, SIN_CIFRAS, type Denominacion, type Metodo } from '~/data/caja'
import { montosDe, otroDia } from '~/data/cajas'
import { fechaDePapel, horaDelTurno, mxn, mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { cajasDelNegocio, nombreDeCaja } from '~/site/cajas'
import { envioSimulado, idDeTrabajo, useIdaVuelta } from '~/site/idavuelta'
import { ajustesPapel } from '~/site/papel-negocio'
import { personaActual } from '~/site/persona'
import { useAnimacion } from '~/site/prefs'
import { mensajeDe, puente } from '~/site/puente'
import { asomar } from '~/site/router'
import { cajaQueCobra, cerrarTurno, cobradoCon, pagosDelTurno, propinasCobradas, reabrirTurno, ticketsDe, useSesion, type Turno } from '~/site/sesion'
import { RESORTES, resorteCss } from '~/tokens'
import { avisar } from '~/ui/aviso'
import { BarraAccion } from '~/ui/barra-accion'
import { cx, Ico, useMedia } from '~/ui/base'
import { HojaMovimiento, HojaTickets } from '~/ui/caja'
import { Cifra } from '~/ui/cifra'
import { EscenaCorte, type PasoCierre } from '~/ui/cobro/corte'
import { useGuion, type Paso } from '~/ui/cobro/guion'
import { Boton, BotonEnlace, Segmentado } from '~/ui/controles'
import { Estado, type TonoEstado } from '~/ui/estado'
import { Impresion } from '~/ui/impresion'
import { hojaDeCorte } from '~/ui/escpos'
import { msDeImpresion, trabajoNuevo, useImpresora } from '~/ui/impresora'
import { Contador, FilaInterruptor, Teclado, teclear } from '~/ui/entradas'
import { Reparto } from '~/ui/graficas'
import { OtraCifra } from '~/ui/otra-cifra'
import { Repartir } from '~/ui/repartir'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { Tecleada, vistoDe } from '~/ui/tecleada'
import { partesDeCorte, renglonesDe, type DatosCorte } from '~/ui/papeles'
import { PapelImpreso } from '~/ui/ticket'

import { AbrirCaja } from './piezas/abrir-caja'

// Corte de caja: la venta del turno, lo que debe haber en el cajón contra lo que se contó y lo que se decide al
// cerrar. Ronda 4: el conteo empieza compacto («¿Cuánto contaste?» con el teclado) y se abre billete por billete;
// manda el último que se usó. El fondo de mañana se elige como la propina de Cobrar (las de siempre u «Otro») y la
// propina de cocina se reparte en una barra. «Cerrar turno» es de la familia del cobro continuo: los pasos se
// trazan en un aro, el aro se vuelve palomita, la palomita vuela al resultado y sale el corte impreso.
// Lo que se cobró en Cobrar durante la visita ya viene sumado.

const centavos = (n: number) => Math.round(n * 100) / 100
/** El efectivo se redondea a cincuenta centavos, que es la moneda más chica que hay en el cajón. */
const aMedios = (n: number) => Math.round(n * 2) / 2
/** El signo va pegado a la cifra (U+2060 no deja que la línea se rompa entre «−» y «$»). */
const conSigno = (n: number) => `${n < 0 ? '−' : '+'}\u2060${mxn(Math.abs(n))}`
const ORDEN: readonly Metodo[] = ['tarjeta', 'efectivo', 'transferencia']

/** Reparte un importe en billetes y monedas, de mayor a menor. */
function enDenominaciones(importe: number) {
  const piezas: Record<number, number> = {}
  let medios = Math.round(importe * 2)
  for (const d of DENOMINACIONES) {
    const n = Math.floor(medios / (d.valor * 2))
    if (n) piezas[d.valor] = n
    medios -= n * d.valor * 2
  }
  return piezas
}

function Renglon({ nombre, children, fuerte }: { nombre: ReactNode; children: ReactNode; fuerte?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-4', fuerte ? 'text-[0.9375rem] font-medium' : 'text-[0.875rem]')}>
      <dt className={fuerte ? undefined : 'text-suave'}>{nombre}</dt>
      <dd className="text-right whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  )
}

/** Una fila del resumen dentro de la barra de confirmación (sobre fondo de tinta: sin colores de estado, el signo y la palabra bastan). */
function ResumenFila({ nombre, children, fuerte }: { nombre: ReactNode; children: ReactNode; fuerte?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-4', fuerte && 'font-medium')}>
      <dt className={fuerte ? undefined : 'opacity-75'}>{nombre}</dt>
      <dd className="text-right whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  )
}

function FilaConteo({ d, piezas, alCambiar }: { d: Denominacion; piezas: number; alCambiar: (n: number) => void }) {
  const nombre = nombreDe(d)
  return (
    <li className="flex items-center gap-3 py-1.5">
      <span className="a-billete" data-tipo={d.tipo} aria-hidden>
        {d.valor < 1 ? '50¢' : d.tipo === 'moneda' ? d.valor : nombre}
      </span>
      <Contador etiqueta={d.tipo === 'billete' ? `Billetes de ${nombre}` : `Monedas de ${nombre}`} valor={piezas} max={400} alCambiar={alCambiar} />
      <span className="min-w-0 flex-1 text-right text-[0.9375rem] tabular-nums">{mxn(d.valor * piezas)}</span>
    </li>
  )
}

type Cierre = {
  /** El turno que se cerró: quién lo abrió y cuándo, hasta qué hora y cuántos tickets. */
  quien: string
  /** Con su día, si fue otro. */
  abrio: string
  caja: string
  /** Era de otro día: hecho su corte, falta abrir la de hoy. */
  otroDia: boolean
  hasta: string
  /** La fecha y la hora del corte, como van en el papel. */
  fecha: string
  tickets: number
  folio: string
  venta: number
  contado: number
  diferencia: number
  deposito: number
  fondo: number
  imprimir: boolean
  enviar: boolean
  cajon: boolean
  /** Centro de la palomita de la escena, para que el resultado la reciba volando. */
  desde?: { x: number; y: number }
}

/** El corte lo hace quien entró con su PIN; la caja la abrió quien la lleva en el turno. */
const quienCierra = (abrio: string) => personaActual()?.nombre ?? abrio

/** Lo del corte que va en el papel. */
const datosDelCorte = (c: Cierre): DatosCorte => ({ caja: c.caja, cajera: c.quien, entrega: quienCierra(c.quien), fecha: c.fecha, desde: c.abrio, hasta: c.hasta, tickets: c.tickets, contado: c.contado, diferencia: c.diferencia, deposito: c.deposito, fondo: c.fondo, venta: c.venta, folio: c.folio })
const trabajoDelCorte = (c: Cierre, veces = ajustesPapel().copias.corte) => trabajoNuevo(msDeImpresion(renglonesDe(partesDeCorte(datosDelCorte(c)))), { papel: (o) => hojaDeCorte(datosDelCorte(c), o), veces })

function Cerrado({ cierre, alReabrir }: { cierre: Cierre; alReabrir: () => void }) {
  const impresora = useImpresora()
  const marca = useRef<HTMLSpanElement>(null)
  const viene = Boolean(cierre.desde)
  // Llega de la escena: la palomita sigue donde estaba y sube a su lugar con un resorte (FLIP), como en Cobrar.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    const el = marca.current
    if (!el || !cierre.desde) return
    const r = el.getBoundingClientRect()
    const { curva, ms } = resorteCss(RESORTES.firme)
    const vuelo = el.animate([{ transform: `translate(${cierre.desde.x - (r.left + r.width / 2)}px, ${cierre.desde.y - (r.top + r.height / 2)}px)` }, { transform: 'none' }], { duration: ms, easing: curva })
    return () => vuelo.cancel()
  }, [cierre.desde])
  // El corte impreso llega solo cuando se pidió imprimir, en cuanto la palomita se asienta.
  const imprimir = impresora.imprimir
  useEffect(() => {
    if (!cierre.imprimir) return
    const t = window.setTimeout(() => imprimir(trabajoDelCorte(cierre)), viene ? 520 : 200)
    return () => window.clearTimeout(t)
    // Una sola vez por cierre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Dentro de la app de la caja, «Dejar el cajón abierto» lo abre de verdad (el pulso del perfil de la app). La app
  // contesta los fallos (sin perfil, desconectada, una de driver) con `ok: false`: entonces el resumen no dice que quedó
  // abierto y un aviso dice por qué.
  const [cajonFallo, setCajonFallo] = useState(false)
  useEffect(() => {
    const p = puente()
    if (!cierre.cajon || !p) return
    let vivo = true
    const fallo = (detalle: string) => {
      if (!vivo) return
      setCajonFallo(true)
      avisar({ titulo: 'El cajón no se abrió', detalle, tono: 'alerta', icono: SquareLock02Icon })
    }
    p.abrirCajon().then(
      (r) => r.ok || fallo(r.mensaje ?? 'Revisa la impresora en los ajustes de la app.'),
      (e) => fallo(mensajeDe(e)),
    )
    return () => {
      vivo = false
    }
    // Una sola vez por cierre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // El resumen al dueño sale al cerrar y es una ida y vuelta (site/idavuelta.ts): aquí se dice si ya le llegó, y si no
  // salió se puede reintentar. El turno queda cerrado de todos modos: el resumen no lo detiene.
  const resumen = useIdaVuelta(envioSimulado)
  const mandarResumen = resumen.mandar
  useEffect(() => {
    if (!cierre.enviar) return
    const t = window.setTimeout(() => mandarResumen({ id: idDeTrabajo('resumen') }), viene ? 520 : 200)
    return () => window.clearTimeout(t)
    // Una sola vez por cierre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (resumen.fase === 'listo') momento('enviado')
    else if (resumen.fase === 'fallo') momento('error')
  }, [resumen.fase])
  const diceResumen = !cierre.enviar ? null : resumen.fase === 'listo' ? 'Resumen enviado al dueño' : resumen.fase === 'fallo' ? 'El resumen no le llegó al dueño: sin conexión' : 'Enviando el resumen al dueño…'
  const diceCajon = cierre.cajon ? (cajonFallo ? 'El cajón no se abrió' : 'El cajón quedó abierto para el retiro') : null
  const palomita = (
    <span ref={marca} className="a-palomita mx-auto" data-viene={viene ? '' : undefined} aria-hidden>
      <svg viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="29" />
        <path d="M20.5 33.2 28.4 41 44 24.5" />
      </svg>
    </span>
  )
  return (
    <div className="mx-auto max-w-[44rem] pt-6 text-center sm:pt-12">
      {viene && palomita}
      <Suelta i={0}>
        {!viene && palomita}
        <p className="a-etiqueta mt-7" role="status">
          Turno cerrado · {cierre.caja} · {cierre.hasta}
        </p>
        <h1 tabIndex={-1} className="sr-only">
          Corte de caja terminado
        </h1>
        <Cifra valor={cierre.venta} decimales={2} prefijo="$" lectura={`Venta del turno ${mxn(cierre.venta)}`} className="mt-2 text-[clamp(3.5rem,11vw,7.5rem)]" />
        {/* Lo que dice el resumen, en regiones siempre montadas: la de estado y, si no llegó, la de alerta. */}
        <p className="sr-only" role="status">
          {resumen.fase === 'fallo' ? '' : (diceResumen ?? '')}
        </p>
        <p className="sr-only" role="alert">
          {resumen.fase === 'fallo' ? (diceResumen ?? '') : ''}
        </p>
        {(diceResumen || diceCajon) && (
          <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-[0.9375rem] text-suave">
            {diceResumen && (
              <span className={cx(resumen.fase === 'fallo' && 'text-alerta')}>
                <span key={resumen.fase} className="a-cambia">
                  {diceResumen}
                </span>
              </span>
            )}
            {resumen.fase === 'fallo' && (
              <Boton tono="secundario" talla="chico" antes={Refresh01Icon} onClick={resumen.reintentar}>
                Reintentar
              </Boton>
            )}
            {diceResumen && diceCajon && <span aria-hidden>·</span>}
            {diceCajon && <span>{diceCajon}</span>}
          </p>
        )}
      </Suelta>
      <Tarjeta i={1} hueco="mt-9" className="p-6 text-left sm:p-7">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <div>
            <dt className="a-etiqueta">Efectivo contado</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn(cierre.contado)}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Diferencia</dt>
            <dd className={cx('mt-1 text-[0.9375rem] font-medium tabular-nums', cierre.diferencia === 0 ? 'text-bien' : 'text-alerta')}>{cierre.diferencia === 0 ? 'Cuadra' : conSigno(cierre.diferencia)}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Al banco</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn(cierre.deposito)}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Fondo de mañana</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn(cierre.fondo)}</dd>
          </div>
        </dl>
        <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-raya pt-6">
          {cierre.otroDia ? (
            <BotonEnlace a="cobrar" icono={ArrowRight01Icon}>
              Abrir la de hoy
            </BotonEnlace>
          ) : (
            <BotonEnlace a="dashboard" icono={ArrowRight01Icon}>
              Ver el día
            </BotonEnlace>
          )}
          <Boton
            tono="secundario"
            antes={PrinterIcon}
            disabled={impresora.ocupada}
            aria-busy={impresora.ocupada || undefined}
            onClick={() => impresora.imprimir(trabajoDelCorte(cierre, impresora.fase === 'impreso' ? 1 : undefined))}
          >
            {impresora.fase === 'lista' ? 'Imprimir el corte' : 'Imprimir otra vez'}
          </Boton>
          <Boton tono="fantasma" antes={Undo02Icon} onClick={alReabrir}>
            Reabrir el turno
          </Boton>
        </div>
      </Tarjeta>
      {impresora.fase !== 'lista' && <Impresion control={impresora} etiqueta={`Corte de ${cierre.caja}`} impreso="Corte impreso" papel={<PapelImpreso partes={partesDeCorte(datosDelCorte(cierre))} />} className="mt-8" />}
    </div>
  )
}

// ─── El conteo del cajón ────────────────────────────────────────────────────

type Manda = 'total' | 'piezas'

/** Lo que dice la diferencia: cuadra, faltan o sobran (o que falta contar). */
function estadoDe(diferencia: number, sinContar: boolean): { tono: TonoEstado; texto: string } {
  if (sinContar) return { tono: 'neutro', texto: 'Sin contar' }
  if (diferencia === 0) return { tono: 'bien', texto: 'Cuadra al centavo' }
  if (diferencia < 0) return { tono: Math.abs(diferencia) > 50 ? 'mal' : 'alerta', texto: `Faltan ${mxn(-diferencia)}` }
  return { tono: 'alerta', texto: `Sobran ${mxn(diferencia)}` }
}

const enTexto = (n: number) => n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * «¿Cuánto contaste?»: compacto, con el teclado; se abre billete por billete sin perder lo tecleado. Manda el último
 * que se usó (teclear o cambiar una pieza) y lo dice arriba de la cifra.
 */
function ConteoCajon({
  esperado,
  escrito,
  alTeclear,
  conteo,
  alContar,
  manda,
  abierto,
  alAbrir,
}: {
  esperado: number
  escrito: string
  alTeclear: (tecla: string) => void
  conteo: Record<number, number>
  alContar: (valor: number, n: number) => void
  manda: Manda
  abierto: boolean
  alAbrir: (v: boolean) => void
}) {
  const id = useId()
  const porPiezas = centavos(DENOMINACIONES.reduce((t, d) => t + d.valor * (conteo[d.valor] ?? 0), 0))
  const tecleado = centavos(Number(escrito || 0))
  const sinContar = manda === 'total' && escrito === ''
  const contado = manda === 'total' ? tecleado : porPiezas
  const estado = estadoDe(centavos(contado - esperado), sinContar)
  const otro = manda === 'total' ? (abierto && porPiezas !== tecleado ? `Billete por billete da ${mxn(porPiezas)}` : '') : escrito !== '' ? `Tecleaste ${mxn(tecleado)}: ya no cuenta` : ''
  const fila = (d: Denominacion) => <FilaConteo key={d.valor} d={d} piezas={conteo[d.valor] ?? 0} alCambiar={(n) => alContar(d.valor, n)} />
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">¿Cuánto contaste?</h2>
        <p className="a-etiqueta">
          Debe haber <span className="font-medium text-tinta tabular-nums">{mxn(esperado)}</span>
        </p>
      </div>
      <div className="a-conteo mt-5 grid items-center gap-x-10 gap-y-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
        <div className="min-w-0">
          {/* Cuál manda, en palabras, arriba de la cifra que cuenta. */}
          <p key={manda} className="a-etiqueta a-cobro-texto">
            {manda === 'total' ? 'Lo que tecleaste' : 'Billete por billete'}
          </p>
          <p className="mt-1" role="img" aria-label={sinContar ? 'Sin contar' : `Contado ${mxn(contado)}`}>
            <Tecleada texto={manda === 'total' ? (escrito ? vistoDe(escrito) : '0') : enTexto(porPiezas)} apagada={sinContar} />
          </p>
          <p className="mt-2.5" aria-live="polite">
            <Estado key={estado.texto} tono={estado.tono} talla="grande" className="a-brinca">
              {estado.texto}
            </Estado>
          </p>
          <p className="a-etiqueta mt-2 min-h-[1.4em]">{otro}</p>
        </div>
        <Teclado etiqueta="Efectivo contado" alPulsar={alTeclear} className="a-teclado-chico" />
      </div>
      <button type="button" className="a-conteo-abre" aria-expanded={abierto} aria-controls={id} onClick={() => alAbrir(!abierto)}>
        <span>{abierto ? 'Ocultar billetes y monedas' : 'Contar billete por billete'}</span>
        {/* La cifra billete por billete sólo cuando ese conteo es el que cuenta: antes de tocar una pieza no dice nada. */}
        {manda === 'piezas' && <span className="a-etiqueta ml-auto tabular-nums">{mxn(porPiezas)}</span>}
        <Ico icon={ArrowDown01Icon} size={18} className="a-conteo-flecha" />
      </button>
      <div id={id} className="a-conteo-piezas" data-abierto={abierto ? '' : undefined} inert={!abierto}>
        <div className="a-conteo-piezas-dentro @container">
          <p className="a-etiqueta pt-4">
            {manda === 'piezas' ? (
              <Estado tono="bien">Este conteo es el que cuenta</Estado>
            ) : (
              'Cambia una pieza y cuenta este conteo en lugar de lo tecleado.'
            )}
          </p>
          {/* Dos columnas cuando la tarjeta las aguanta (no la pantalla): a 1024 px la tarjeta es angosta. */}
          <div className="mt-3 grid gap-x-12 gap-y-6 @2xl:grid-cols-2">
            <div>
              <h3 className="a-etiqueta">Billetes</h3>
              <ul className="mt-2">{DENOMINACIONES.filter((d) => d.tipo === 'billete').map(fila)}</ul>
            </div>
            <div>
              <h3 className="a-etiqueta">Monedas</h3>
              <ul className="mt-2">{DENOMINACIONES.filter((d) => d.tipo === 'moneda').map(fila)}</ul>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

// ─── La pantalla ────────────────────────────────────────────────────────────

const FONDOS = montosDe(cajasDelNegocio().monto).map((v) => ({ value: String(v), label: mxn0(v) }))
/** Lo que dura cada paso del cierre en el aro (ms). */
const PASO_MS = 520

/** El corte es de un turno: con la caja cerrada (y sin un corte recién hecho a la vista) lo que toca es abrirla. */
export default function Corte() {
  const s = useSesion()
  const turno = s.turno ?? s.turnoPrevio
  const [hecho, setHecho] = useState<Cierre | null>(null)
  const cierre = !s.turno && hecho?.folio === turno?.folio ? hecho : null
  // Una vez a la vista, «Abrir caja» se queda hasta que se diga qué sigue: al abrirla todavía se ve cómo quedó.
  const [cajas, setCajas] = useState(false)
  const toca = !s.turno && !cierre
  if (toca && !cajas) setCajas(true)
  if (toca || cajas || !turno) return <AbrirCaja donde="corte" alSeguir={() => setCajas(false)} />
  // Cada turno trae su corte en blanco; reabrir el que se acaba de cerrar conserva lo contado.
  return <CorteDe key={turno.folio} turno={turno} cierre={cierre} ponCierre={setHecho} alVerCajas={() => setCajas(true)} />
}

function CorteDe({ turno, cierre, ponCierre, alVerCajas }: { turno: Turno; cierre: Cierre | null; ponCierre: (c: Cierre | null) => void; alVerCajas: () => void }) {
  const s = useSesion()
  const caja = nombreDeCaja(s.aqui)
  const abrio = turno.dia ? `${otroDia(turno.dia, new Date()).corto} ${turno.abrio}` : turno.abrio
  /** Lo que ya traía el turno con el que abre la página; uno nuevo empieza en cero. */
  const antes = turno.ejemplo ? CIFRAS_EJEMPLO[turno.ejemplo] : SIN_CIFRAS
  const efectivoCobrado = aMedios(cobradoCon(s, 'efectivo'))
  const movimientos = s.movimientos.reduce((t, m) => t + m.monto, 0)
  const [conteo, setConteo] = useState<Record<number, number>>(() => {
    // El conteo billete por billete arranca con lo que debería haber (en el ejemplo, con sus cuatro pesos de menos).
    const deHoy = turno.ejemplo === 'hoy'
    const extra = enDenominaciones(deHoy ? efectivoCobrado : Math.max(0, turno.fondo + antes.venta.efectivo + efectivoCobrado + movimientos))
    return Object.fromEntries(DENOMINACIONES.map((d) => [d.valor, (deHoy ? (CONTEO_INICIAL[d.valor] ?? 0) : 0) + (extra[d.valor] ?? 0)]))
  })
  const [escrito, setEscrito] = useState('')
  const [manda, setManda] = useState<Manda>('total')
  const [abierto, setAbierto] = useState(false)
  const [fondo, setFondo] = useState(cajasDelNegocio().monto)
  const [cocina, setCocina] = useState(30)
  const [imprimir, setImprimir] = useState(true)
  const [enviar, setEnviar] = useState(true)
  const [cajon, setCajon] = useState(false)
  const [movimiento, setMovimiento] = useState(false)
  const [tickets, setTickets] = useState(false)
  const { fase, correr, reiniciar } = useGuion()
  const [paso, setPaso] = useState(-1)
  const discoRef = useRef<HTMLDivElement>(null)
  const animada = useAnimacion('cobro')
  // En el teléfono, las cifras rápidas van en el segmentado mediano para caber hasta en 360 px.
  const chico = useMedia('(max-width: 639.98px)')

  // Al cerrar, el fondo se calma: pasa a la paleta cielo.
  useEffect(() => {
    if (!cierre) return
    asomar('cielo')
    return () => asomar(null)
  }, [cierre])

  // El fondo acompaña el cierre: la paleta uva mientras se hacen los pasos y cielo en cuanto todo queda hecho (el
  // momento «turno cerrado» la trae desde el disco, con su luz). Si se sale de la pantalla a media secuencia, se devuelve.
  useEffect(() => {
    if (fase === 'reposo') return
    const acabo = fase === 'pliega' || fase === 'listo' || fase === 'sale'
    asomar(acabo ? 'cielo' : 'uva')
  }, [fase])
  // El turno cerrado suena en el mismo cuadro en que el aro se pliega en la palomita.
  useLayoutEffect(() => {
    if (fase === 'pliega') momento('turnoCerrado', { desde: discoRef.current })
  }, [fase])

  // Cerrar (o reabrir) cambia toda la pantalla y el botón que se tocó desaparece: arriba, y el foco al título nuevo.
  const primero = useRef(true)
  useEffect(() => {
    if (primero.current) return void (primero.current = false)
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
  }, [cierre !== null])

  const porMetodo = Object.fromEntries(ORDEN.map((m) => [m, centavos(antes.venta[m] + cobradoCon(s, m))])) as Record<Metodo, number>
  const venta = centavos(ORDEN.reduce((t, m) => t + porMetodo[m], 0))
  /** La parte de la venta que se cobró con `m` (0 si todavía no hay venta). */
  const parteDe = (m: Metodo) => (venta > 0 ? porMetodo[m] / venta : 0)
  const ventasEfectivo = centavos(antes.venta.efectivo + efectivoCobrado)
  const esperado = centavos(turno.fondo + movimientos + ventasEfectivo)
  const losTickets = ticketsDe(pagosDelTurno(s))
  const cuantosTickets = antes.tickets + losTickets.filter((t) => !t.pagos[0].ejemplo && !t.cancelado).length - losTickets.filter((t) => t.pagos[0].ejemplo && t.cancelado).length
  const porPiezas = centavos(DENOMINACIONES.reduce((t, d) => t + d.valor * (conteo[d.valor] ?? 0), 0))
  const sinContar = manda === 'total' && escrito === ''
  const contado = manda === 'total' ? centavos(Number(escrito || 0)) : porPiezas
  const diferencia = centavos(contado - esperado)
  const deposito = Math.max(0, centavos(contado - fondo))
  const propinas = centavos(antes.propinas + propinasCobradas(s))

  if (cierre)
    return (
      <Cerrado
        cierre={cierre}
        alReabrir={() => {
          reiniciar()
          setPaso(-1)
          reabrirTurno()
          ponCierre(null)
        }}
      />
    )

  const datos = { caja, otroDia: turno.dia !== undefined && cajaQueCobra(s) === null, quien: turno.quien, abrio, hasta: horaDelTurno(), fecha: fechaDePapel(), tickets: cuantosTickets, folio: turno.folio, venta, contado, diferencia, deposito, fondo, imprimir, enviar, cajon }
  /** Cerrar el turno cierra la caja: desde aquí no se cobra hasta abrir otro. */
  const cerrarCon = (c: Cierre) => {
    cerrarTurno(c.fondo)
    ponCierre(c)
  }
  // Los pasos del aro: los que de verdad se hacen al cerrar, en su orden.
  const pasos: PasoCierre[] = [
    { id: 'cajon', texto: diferencia === 0 ? 'Cuadrando el cajón…' : 'Anotando la diferencia…', sub: `Contado ${mxn(contado)}` },
    { id: 'corte', texto: 'Guardando el corte…', sub: `Folio ${turno.folio}` },
    ...(imprimir ? [{ id: 'imprime', texto: 'Mandando el corte a la impresora…', sub: 'Impresora de la barra' }] : []),
    ...(enviar ? [{ id: 'envia', texto: 'Preparando el resumen para el dueño…', sub: 'Sale por WhatsApp al cerrar' }] : []),
  ]
  const cerrar = () => {
    // Sin la animación (o en «calma»): sin aro ni escena, pero la pantalla no se corta en seco: lo del corte se
    // funde (`data-sale`, ≤ 150 ms en calma) y entonces entra el resultado.
    if (!animada) {
      momento('turnoCerrado')
      return correr([
        [0, 'sale'],
        [140, () => cerrarCon(datos)],
      ])
    }
    const fin = 300 + pasos.length * PASO_MS + 80
    const guion: Paso[] = [
      [0, 'entra'],
      [0, () => setPaso(0)],
      [300, 'espera'],
      // Cada tramo del aro que se completa suena (el último lo dice el pliegue).
      ...pasos.slice(1).map(
        (_, i): Paso => [
          300 + (i + 1) * PASO_MS,
          () => {
            setPaso(i + 1)
            momento('pasoCierre', { desde: discoRef.current })
          },
        ],
      ),
      [fin, 'pliega'],
      [fin + 650, 'listo'],
      [fin + 750, 'sale'],
      [
        fin + 990,
        () => {
          const r = discoRef.current?.getBoundingClientRect()
          cerrarCon({ ...datos, desde: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined })
        },
      ],
    ]
    correr(guion)
  }
  const enEscena = fase !== 'reposo'
  // «Cerrar turno» apagado dice lo que falta y, al tocarlo, lleva ahí: el foco al teclado del conteo, a la vista.
  const faltaContar = () => {
    const tecla = document.querySelector<HTMLElement>('.g-conteo .a-teclado-chico button:not(:disabled)')
    tecla?.focus({ preventScroll: true })
    tecla?.scrollIntoView({ block: 'center' })
  }
  const fondoRapido = FONDOS.some((f) => Number(f.value) === fondo) ? String(fondo) : 'otro'

  return (
    <>
      <div data-sale={fase === 'sale' ? '' : undefined} className="a-corte-raiz grid grid-cols-1 items-start gap-4 pt-4 lg:grid-cols-12">
        <Suelta i={0} className="a-corte-bloque min-w-0 lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:pt-4">
          <p className="a-etiqueta">Corte de caja</p>
          <h1 tabIndex={-1} className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em] rounded-control outline-offset-4">
            {caja}
          </h1>
          <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] text-suave">
            <span>
              <span className="font-medium text-tinta">{turno.quien}</span> · abrió <span className="font-medium text-tinta tabular-nums">{abrio}</span> con{' '}
              <span className="font-medium text-tinta tabular-nums">{mxn0(turno.fondo)}</span>
              {quienCierra(turno.quien) !== turno.quien && (
                <>
                  {' '}
                  · cierra <span className="font-medium text-tinta">{quienCierra(turno.quien)}</span>
                </>
              )}
            </span>
            {/* Los tickets del turno: verlos y, si uno se cobró mal, cancelarlo (con su porqué y el PIN de gerencia). */}
            <Boton tono="secundario" talla="chico" antes={Invoice01Icon} onClick={() => setTickets(true)}>
              <span className="tabular-nums">{cuantosTickets}</span> {cuantosTickets === 1 ? 'ticket' : 'tickets'}
            </Boton>
            {cajasDelNegocio().cajas.length > 1 && (
              <Boton tono="secundario" talla="chico" disabled={enEscena} onClick={alVerCajas}>
                Cajas
              </Boton>
            )}
          </p>
        </Suelta>

        {/* La venta del turno, directa sobre el gradiente, y cómo se cobró. */}
        {/* Orden de llegada (ui/construir.ts): lo esperado (venta y «debe haber») primero, luego el conteo y al final lo de mañana. */}
        <Suelta i={0} className="a-corte-bloque min-w-0 pt-3 lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:pt-6 lg:pb-3">
          <p className="a-etiqueta">Venta del turno</p>
          <Cifra valor={venta} decimales={2} prefijo="$" lectura={mxn(venta)} className="-my-[0.07em] text-[clamp(3.5rem,8.6vw,7.5rem)]" />
          {/* Sin leyenda: la fila de abajo ya dice cada forma de pago, con su parte junto a la cifra. */}
          <Reparto className="mt-7 max-w-[34rem]" etiqueta="Cómo se cobró el turno" leyenda={false} partes={ORDEN.map((m) => ({ nombre: METODOS[m].nombre, parte: parteDe(m) }))} />
          <dl className="mt-5 flex max-w-[34rem] flex-wrap gap-x-10 gap-y-3">
            {ORDEN.map((m) => (
              <div key={m}>
                <dt className="a-etiqueta">{METODOS[m].nombre}</dt>
                <dd className="mt-0.5 text-[1.25rem] font-light tracking-[-0.02em] tabular-nums">
                  {mxn(porMetodo[m])} <span className="text-[0.9375rem] font-normal tracking-normal text-suave">{Math.round(parteDe(m) * 100)}{'\u00a0'}%</span>
                </dd>
              </div>
            ))}
          </dl>
        </Suelta>

        <Tarjeta i={1} hueco="a-corte-bloque g-cajon lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1" className="p-6 sm:p-7">
          <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">Efectivo en el cajón</h2>
          <p className="a-etiqueta mt-1">Lo que entró y salió además de las ventas.</p>
          <dl className="mt-5 grid gap-2.5">
            <Renglon
              nombre={
                <>
                  Fondo inicial <span className="text-tenue tabular-nums">{abrio}</span>
                </>
              }
            >
              {conSigno(turno.fondo)}
            </Renglon>
            <Renglon nombre="Ventas en efectivo">{conSigno(ventasEfectivo)}</Renglon>
            {s.movimientos.map((m) => (
              <Renglon
                key={m.id}
                nombre={
                  <>
                    {m.concepto} <span className="text-tenue tabular-nums">{m.hora}</span>
                  </>
                }
              >
                {conSigno(m.monto)}
              </Renglon>
            ))}
          </dl>
          {/* Lo que no es venta se registra aquí mismo: se ve en la lista y mueve el «debe haber». */}
          <Boton tono="secundario" talla="chico" antes={MoneySend01Icon} onClick={() => setMovimiento(true)} className="mt-4">
            Registrar entrada o salida
          </Boton>
          <div className="mt-5 border-t border-raya pt-5">
            <p className="a-etiqueta">Debe haber</p>
            <Cifra valor={esperado} decimales={2} prefijo="$" lectura={mxn(esperado)} className="mt-1 text-[2.75rem]" />
          </div>
        </Tarjeta>

        <Tarjeta i={2} hueco="a-corte-bloque g-conteo lg:col-span-7 lg:col-start-1 lg:row-start-3" className="p-6 sm:p-7">
          <ConteoCajon
            esperado={esperado}
            escrito={escrito}
            alTeclear={(t) => {
              setManda('total')
              setEscrito((e) => teclear(e, t))
            }}
            conteo={conteo}
            alContar={(valor, n) => {
              setManda('piezas')
              setConteo((c) => ({ ...c, [valor]: n }))
            }}
            manda={manda}
            abierto={abierto}
            alAbrir={setAbierto}
          />
        </Tarjeta>

        {/* Lo de mañana y el cierre, juntos a la derecha: el conteo puede crecer sin separarlos. */}
        <div className="grid min-w-0 content-start gap-4 lg:col-span-5 lg:col-start-8 lg:row-start-3">
          <Tarjeta i={3} hueco="a-corte-bloque" className="p-6 sm:p-7">
            <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">Para mañana</h2>
            <div className="mt-5 flex items-baseline justify-between gap-3">
              <h3 className="a-etiqueta">Fondo de caja</h3>
              <p className="a-etiqueta">
                Al banco <span className="font-medium text-tinta tabular-nums">{mxn(deposito)}</span>
              </p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Segmentado etiqueta="Fondo de caja para mañana" opciones={FONDOS} valor={fondoRapido} alCambiar={(v) => setFondo(Number(v))} talla={chico ? 'md' : 'lg'} />
              <OtraCifra
                titulo="Otro fondo"
                nota={sinContar ? undefined : `Contado ${mxn(contado)}`}
                modos={[{ id: 'monto', nombre: 'Monto', unidad: 'pesos', tope: 20000, pasado: `Hasta ${mxn0(20000)}`, equivale: (v) => `al banco ${mxn(Math.max(0, centavos(contado - v)))}`, teclado: 'Fondo de caja para mañana' }]}
                actual={{ modo: 'monto', valor: fondo }}
                propia={fondoRapido === 'otro'}
                etiqueta={fondoRapido === 'otro' ? mxn0(fondo) : 'Otro'}
                nombre={fondoRapido === 'otro' ? `Fondo propio: ${mxn0(fondo)}. Cambiarlo` : 'Otro fondo de caja'}
                accion="Dejar este fondo"
                alUsar={(_, v) => setFondo(v)}
                className="max-sm:w-full"
              />
            </div>
            <div className="mt-6 border-t border-raya pt-5">
              <h3 className="a-etiqueta">
                Propina para cocina <span className="text-tenue">· de {mxn(propinas)}</span>
              </h3>
              <Repartir className="mt-3" valor={cocina} alCambiar={setCocina} total={propinas} izquierda="Cocina" derecha="Piso" etiqueta="Parte de la propina para cocina" />
            </div>
          </Tarjeta>

          <Tarjeta i={3} hueco="a-corte-cierre" className="relative flex flex-col p-6 sm:p-7">
            <div inert={enEscena} data-oculto={enEscena ? '' : undefined} className="a-corte-cierre-contenido flex flex-1 flex-col">
              <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">Al cerrar</h2>
              <div className="mt-2 mb-5 divide-y divide-raya">
                <FilaInterruptor titulo="Imprimir el corte" nota="Sale en la impresora de la barra." activo={imprimir} alCambiar={setImprimir} />
                <FilaInterruptor titulo="Enviar el resumen al dueño" nota="Por WhatsApp, con la venta y la diferencia." activo={enviar} alCambiar={setEnviar} />
                <FilaInterruptor titulo="Dejar el cajón abierto" nota="Para sacar el depósito del banco." activo={cajon} alCambiar={setCajon} />
              </div>
              {sinContar && <p id="corte-falta" className="a-etiqueta mb-3 text-center">Cuenta el cajón para poder cerrar.</p>}
              {/* «Cerrar turno» es una píldora que se transforma en la barra de confirmación: la pregunta, el resumen y las
                  dos acciones. Al confirmar con la animación encendida, la barra se queda y se desvanece con lo demás de
                  la tarjeta mientras entra la escena del cierre. */}
              <BarraAccion
                completo
                className="mt-auto"
                etiqueta="Cerrar turno"
                icono={SquareLock02Icon}
                disabled={sinContar}
                descripcion="corte-falta"
                alFaltar={faltaContar}
                nombre={`Confirmar el cierre del turno de ${caja}`}
                aviso={
                  diferencia === 0
                    ? 'El cajón cuadra. Después de cerrar ya no se cobra en este turno.'
                    : `¿Cerrar con ${diferencia < 0 ? 'un faltante' : 'un sobrante'} de ${mxn(Math.abs(diferencia))}? Queda anotado.`
                }
                detalle={
                  <dl className="grid gap-1.5">
                    <ResumenFila nombre="Venta del turno">{mxn(venta)}</ResumenFila>
                    <ResumenFila nombre="Debe haber en el cajón">{mxn(esperado)}</ResumenFila>
                    <ResumenFila nombre="Contado">{mxn(contado)}</ResumenFila>
                    <ResumenFila nombre="Diferencia">{diferencia === 0 ? 'Cuadra' : conSigno(diferencia)}</ResumenFila>
                    <ResumenFila nombre="Depósito al banco" fuerte>
                      {mxn(deposito)}
                    </ResumenFila>
                  </dl>
                }
                acciones={[
                  { id: 'cancelar', nombre: 'Cancelar' },
                  { id: 'cerrar', nombre: 'Cerrar turno', icono: SquareLock02Icon, tono: 'fuerte', onClick: cerrar, cierra: !animada },
                ]}
              />
            </div>
            {animada && <EscenaCorte fase={fase} discoRef={discoRef} pasos={pasos} paso={paso} fin="Turno cerrado" subFin={`${caja} · ${datos.hasta}`} />}
          </Tarjeta>
        </div>
      </div>
      <HojaMovimiento abierta={movimiento} alCerrar={() => setMovimiento(false)} enCajon={esperado} />
      <HojaTickets abierta={tickets} alCerrar={() => setTickets(false)} />
    </>
  )
}
