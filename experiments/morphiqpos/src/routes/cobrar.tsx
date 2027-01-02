import { Add01Icon, Alert02Icon, ArrowRight01Icon, BankIcon, Cash01Icon, CreditCardIcon, Discount01Icon, Invoice01Icon, PrinterIcon, Refresh01Icon, SmartphoneNfcIcon, Tick02Icon, UserIcon, WhatsappIcon } from '@hugeicons/core-free-icons'
import type { PagoEnPantalla, RenglonEnPantalla, TarjetaAlCobrar as Suma } from '@morphiqpos/contracts'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'

import { billetesPara, METODOS, type Metodo } from '~/data/caja'
import { desgloseDe, nombreDelIva, type Desglose } from '~/data/iva'
import { comoSeLlama, cuentaDe, esDeLlevar, estaLista, faltanDe, horaDe } from '~/data/llevar'
import { CATEGORIAS, extrasDe, importeDe, nombreDe, piezasDe, platillo as platilloDe, resumenDe, type Linea } from '~/data/menu'
import { mesaDelPapel } from '~/data/papel'
import { enServicio, esperaCobro, fechaDePapel, MESEROS, mxn, mxn0, NEGOCIO } from '~/data/restaurante'
import { estadoVisual } from '~/data/salon'
import { mallaCss } from '~/fondo/malla'
import { enlaceDeTarjeta } from '~/fidelidad/enlace'
import { momento } from '~/momentos'
import { deQuienes, mandaAlCobrar, quitaAlCobrar } from '~/portal/pedido'
import { usePropinaDelPortal } from '~/portal/pos/propina'
import { useCarta } from '~/site/carta'
import { avisarCobrado, avisarDeSuTarjeta, avisarSiCambio, porCancelar } from '~/site/cobrado'
import { cobroDe, cobroSin, pagaSolo, porMandar, propinaDe, terminarCobro, tomarCobro, type Ajuste, type Toma } from '~/site/cobro'
import { useClienteDeMesa } from '~/site/datos/clientes'
import { alDia, cobrarVivo, sobreDe, type Queda } from '~/site/datos/cobrar-vivo'
import { esDeGesto, NoSeSabe as SinRespuesta } from '~/site/datos/gesto'
import { tomarAnotado } from '~/site/datos/tarjeta-viva'
import { traerVenta } from '~/site/datos/ventas-vivas'
import { alSalirConTarjeta, DE_UN_TOQUE, diceTarjeta, SI_NO_PASO, yaCobro } from '~/site/dice-tarjeta'
import { anotarCobro, useTerminal } from '~/site/en-terminal'
import { enCamino, idDeTrabajo, type Vuelta } from '~/site/idavuelta'
import { mandarParaCobrar, propinaElegida, quitarParaCobrar } from '~/site/para-cobrar'
import { hayFrecuentes, useFrecuentesDelMotor } from '~/site/frecuentes'
import { ajustesPapel } from '~/site/papel-negocio'
import { entregarBolsa, sacarPedido, usePedidos } from '~/site/llevar'
import { usePersona } from '~/site/persona'
import { animacionActiva, seMueve, usePrefs, type ModoDividir } from '~/site/prefs'
import { asomar, navegar } from '~/site/router'
import { puede } from '~/site/routes'
import { laMesa, lugarDe } from '~/site/nombres'
import { brutoDe, cajaQueCobra, centavos, cobroAbierto, cobroPorSaberse, consumoDe, cuentaAbierta, descuentoDe, elegirMesa, empezarCobro, exigir, hayDinero, ivaDe, lineasDe, nombreDeMesa, partesPagadas, sesion, soltarCobro, usarCaja, useGesto, useSesion, type Descuento, type Propina } from '~/site/sesion'
import { diceTerminal, TERMINAL, type Cobro, type FalloTerminal } from '~/site/terminal'
import { ticketDelCobro } from '~/site/ticket-del-cobro'
import { tomarVentaGuardada, useVentaGuardada, useVentaSeSabe, ventaGuardada } from '~/site/venta-guardada'
import { PALETAS, RESORTES, resorteCss, type PaletaId } from '~/tokens'
import { avisar } from '~/ui/aviso'
import { cx, Ico, useMedia, vars } from '~/ui/base'
import { Cifra } from '~/ui/cifra'
import { HojaCliente } from '~/ui/cuenta/cliente'
import { HojaDescuento, nombreDescuento, pctTexto } from '~/ui/cuenta/descuento'
import { SuPremio } from '~/ui/cuenta/premio'
import { HojaRepartir } from '~/ui/cuenta/repartir'
import { BotonEnvio } from '~/ui/boton-envio'
import { Boton, BotonEnlace, BotonLiquido, Segmentado } from '~/ui/controles'
import { Estado } from '~/ui/estado'
import { EstadoVuelta } from '~/ui/idavuelta'
import { Contador, Teclado, teclear } from '~/ui/entradas'
import { OtraCifra } from '~/ui/otra-cifra'
import { HojaAgregar } from '~/ui/cobro/agregar'
import { AntesDeSalir } from '~/ui/cobro/antes-de-salir'
import { conQuePago, ConVarias } from '~/ui/cobro/con-varias'
import { NadieLoMando, type PorDecidir } from '~/ui/cobro/nadie-lo-mando'
import { NoSeSabe } from '~/ui/cobro/no-se-sabe'
import { HojaCancelarCobro, HojaPagos, regresarPago } from '~/ui/cobro/pagos'
import { ConBilletes, useBilletes, useGavetaDelCobro } from '~/ui/cobro/billetes'
import { EscenaEfectivo } from '~/ui/cobro/efectivo'
import { useGuion, type Paso } from '~/ui/cobro/guion'
import { EscenaTarjeta } from '~/ui/cobro/tarjeta'
import { EscenaTransferencia } from '~/ui/cobro/transferencia'
import { Impresion } from '~/ui/impresion'
import { compartir, sePuedeCompartir, textoDeTicket, ticketParaCompartir } from '~/site/compartir'
import { papelesDeTicket } from '~/ui/escpos'
import { msDeImpresion, trabajoNuevo, useImpresora } from '~/ui/impresora'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableNota, DesplegableTitulo, Selector, type OpcionSelector } from '~/ui/menus'
import { partesDeTicket, renglonesDe, type DatosTicket } from '~/ui/papeles'
import { PapelTicket } from '~/ui/ticket'
import { ElegirMesa } from '~/ui/elegir-mesa'
import { BolsaMini } from '~/ui/llevar/mini'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { TarjetaAlCobrar } from '~/ui/tarjeta-al-cobrar'
import { SinMesas } from '~/ui/mesas/sin-mesas'
import { SeAcaboYaCobrado } from '~/ui/mesas/ya-cobrado'

import { AbrirCaja } from './piezas/abrir-caja'

// Cobrar: el total enorme directo sobre el gradiente, y a su lado la forma de pago con su teclado. Debajo del total,
// una sola tarjeta con lo que se ajusta antes de cobrar: la propina (las de siempre o una propia, en porcentaje o en
// monto), en cuántas partes se divide y la cuenta, que se abre en un menú líquido. Así la pantalla cabe sin
// desplazarse con cualquier cuenta (ronda 4). Al cobrar la última parte, el fondo se funde a otra paleta y la mesa
// queda por limpiar.

/** El fondo acompaña el cobro continuo: una paleta por método mientras se cobra y la lima al confirmar. */
const PALETA_COBRO: Record<Metodo | 'exito', PaletaId> = { tarjeta: 'electrico', efectivo: 'cielo', transferencia: 'uva', exito: 'lima' }

/** Desde `pliega` hasta el recibo es igual para todos: 550 ms de pliegue, 100 de pausa y 240 de salida. */
const cierre = (t: number, fin: () => void): Paso[] => [[t, 'pliega'], [t + 650, 'listo'], [t + 750, 'sale'], [t + 990, fin]]

/**
 * Los guiones de efectivo, de transferencia y de la tarjeta que se anota de un toque (ms desde que se pulsa «Cobrar»; la secuencia cabe
 * en ~2.5 s). Con terminal, la tarjeta no tiene guion: su escena la sigue, y ella contesta cuando contesta (site/terminal.ts).
 */
function guionDe(metodo: Metodo, cambio: boolean, cifra: () => void, fin: () => void): Paso[] {
  const { pasos, dura } = aperturaDe(metodo, cambio, cifra)
  return [...pasos, ...cierre(dura, fin)]
}
/** Hasta antes de la palomita. Con el motor, ahí se espera a que el servidor diga que quedó cobrado. */
function aperturaDe(metodo: Metodo, cambio: boolean, cifra: () => void): { pasos: Paso[]; dura: number } {
  if (metodo !== 'efectivo') return { pasos: [[0, 'entra'], [350, 'espera']], dura: 1350 }
  return cambio ? { pasos: [[0, 'entra'], [300, cifra], [600, 'cambio']], dura: 1500 } : { pasos: [[0, 'entra']], dura: 900 }
}

/** «Sin propina» y las que el negocio ofrece (Ventas y cobro). */
const rapidasDe = (sugeridas: readonly number[]) => [0, ...sugeridas].map((p) => ({ value: String(p), label: p === 0 ? 'Sin propina' : `${p}\u00a0%` }))

/** El porcentaje que es la propina del consumo, con un decimal si no es entero. */
const pctDe = (p: Propina, consumo: number) => (p.modo === 'pct' ? p.valor : consumo > 0 ? Math.round((p.valor / consumo) * 1000) / 10 : 0)

const FORMAS = [
  { value: 'efectivo', label: 'Efectivo', icon: <Ico icon={Cash01Icon} size={16} /> },
  { value: 'tarjeta', label: 'Tarjeta', icon: <Ico icon={CreditCardIcon} size={16} /> },
  { value: 'transferencia', label: 'SPEI', icon: <Ico icon={BankIcon} size={16} />, 'aria-label': 'Transferencia SPEI' },
] as const
/** Las mismas formas en la lista que estira su cuello desde el botón (panel: «Forma de pago»). */
const FORMAS_LISTA: readonly OpcionSelector<Metodo>[] = [
  { value: 'efectivo', label: 'Efectivo', icono: Cash01Icon },
  { value: 'tarjeta', label: 'Tarjeta', icono: CreditCardIcon },
  { value: 'transferencia', label: 'Transferencia SPEI', icono: BankIcon },
]

/** Cómo se divide: parejo, o cada quien lo que pidió (ui/cuenta/repartir.tsx). */
const DIVIDIR: readonly { value: ModoDividir; label: string }[] = [
  { value: 'iguales', label: 'Partes iguales' },
  { value: 'platillos', label: 'Cada quien lo suyo' },
]

type Recibo = {
  mesa: number
  /** Cómo se llamaba la mesa, si tenía nombre propio. */
  lugar?: string
  total: number
  propina: number
  /** Lo que ya había pagado al reservar, y lo que le sobró. */
  anticipo: number
  sobra: number
  metodo: Metodo
  cambio: number
  partes: number
  folio: string
  /** Entró algo mientras se cobraba: la mesa sigue abierta, y esto falta. */
  abierta: boolean
  falta: number
  /** A nombre de quién quedó la cuenta: a su número va el ticket por WhatsApp. */
  cliente?: { nombre: string; telefono: string }
  /** Sólo con el motor: para cancelar este cobro. `centavos`: lo que se cobró, con su propina. */
  cuenta?: { id: string; centavos: number; pagos: readonly PagoEnPantalla[]; renglones: readonly RenglonEnPantalla[] }
  /** Sólo con el motor: la cuenta para la tarjeta de cliente frecuente, y lo que ya le sumó. */
  suTarjeta?: { cuenta: string; suma?: Suma }
  /** El ticket tal como se imprime: las líneas se guardan al cobrar, porque la mesa se queda sin comanda. */
  ticket: DatosTicket
  /** Centro de la palomita de la escena, para que el recibo la reciba volando. */
  desde?: { x: number; y: number }
  /** Con varias formas de pago: cuánto con cada una. */
  conQue?: string
}

/** Una fila de «concepto … importe». */
function Renglon({ nombre, children, fuerte }: { nombre: ReactNode; children: ReactNode; fuerte?: boolean }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-4', fuerte ? 'text-[0.9375rem] font-medium' : 'text-[0.8125rem]')}>
      <dt className={fuerte ? undefined : 'text-suave'}>{nombre}</dt>
      <dd className="whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  )
}

// ─── Las formas de pago ─────────────────────────────────────────────────────

/**
 * `deja`: el cambio se puede quedar de propina (`puede`: ahora mismo). Sin ella, aquí no se habla de propina.
 * `billetes`: con ese ajuste, se anota con qué pagaron y qué se dio. Con la gaveta abierta, sus montones toman el lugar de las teclas.
 */
function Efectivo({ aPagar, escrito, setEscrito, deja, billetes }: { aPagar: number; escrito: string; setEscrito: (f: (e: string) => string) => void; deja?: { puede: boolean; hace: () => void }; billetes?: ReturnType<typeof useBilletes> }) {
  const sinTeclas = useGavetaDelCobro() && billetes !== undefined
  const recibido = Number(escrito || 0)
  const alcanza = recibido >= aPagar - 0.004
  const [entero, decimal] = escrito.split('.')
  const visto = `${Number(entero || 0).toLocaleString('es-MX')}${decimal !== undefined ? `.${decimal}` : ''}`
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="a-etiqueta">Recibido</p>
          <p className="a-cifra mt-1 flex items-baseline text-[2.75rem]" role="img" aria-label={`Recibido ${mxn(recibido)}`}>
            <span aria-hidden className="mr-[0.08em] self-start pt-[0.3em] text-[0.42em] font-normal text-suave">
              $
            </span>
            <span aria-hidden className={escrito ? undefined : 'text-tenue'}>
              {visto}
            </span>
          </p>
        </div>
        <div className="relative">
          <p className="pb-1 text-right" aria-live="polite" aria-atomic="true">
            <span className="a-etiqueta block">{alcanza ? 'Cambio' : 'Faltan'}</span>
            <span className={cx('block text-[1.25rem] font-medium tracking-[-0.02em] tabular-nums', alcanza ? 'text-bien' : 'text-alerta')}>{mxn(Math.abs(recibido - aPagar))}</span>
          </p>
          {deja && (
            <button type="button" className="a-deja-cambio" disabled={!deja.puede} onClick={deja.hace}>
              Dejarlo de propina
            </button>
          )}
        </div>
      </div>
      {/* Una sola fila: si no caben, se desliza de lado y su borde se desvanece por donde queda algo. */}
      <div className="a-cobro-rapidos a-desliza-x -mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 py-0.5">
        <button type="button" className="a-pestana a-hundido shrink-0" data-talla="chica" onClick={() => setEscrito(() => String(centavos(aPagar)))}>
          Exacto
        </button>
        {billetesPara(aPagar).map((b) => (
          <button key={b} type="button" className="a-pestana a-hundido shrink-0 tabular-nums" data-talla="chica" onClick={() => setEscrito(() => String(b))}>
            {mxn0(b)}
          </button>
        ))}
      </div>
      <div className="cb-teclas" data-plegadas={sinTeclas ? '' : undefined} inert={sinTeclas}>
        <Teclado className="a-cobro-teclado mt-4" etiqueta="Efectivo recibido" alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
      </div>
      {billetes && <ConBilletes b={billetes} recibido={recibido} cambio={Math.max(0, centavos(recibido - aPagar))} />}
    </div>
  )
}

/**
 * La tarjeta del cliente como objeto y, debajo, lo que dice la terminal: lista, en camino o, si no se cobró, por qué
 * y cómo seguir. (Con la animación de cobro encendida, mientras va en camino lo cuenta la escena.) `conOtra`: está con el
 * cobro de otra mesa. `deUnToque`: aquí nadie espera a la terminal. `alNoPaso`: hay un cobro del que no se sabe, y aquí se puede decir
 * que no pasó.
 */
function ConTarjeta({ vuelta, deUnToque, conOtra, alNoPaso, alDejar }: { deUnToque: boolean; vuelta: Vuelta<Cobro, FalloTerminal> & { duda: boolean; porque?: string }; conOtra?: number; alNoPaso?: () => void; /** Ya quedó por aclarar: se suelta. */ alDejar?: () => void }) {
  const { tema } = usePrefs()
  const dicho = deUnToque ? DE_UN_TOQUE : conOtra === undefined ? dice(vuelta) : { titulo: `${TERMINAL} está con ${laMesa(conOtra)}`, detalle: 'Espera a que termine, o cobra de otra forma.' }
  return (
    <div className="grid place-items-center py-3 text-center">
      <div className="a-plastico" data-espera={enCamino(vuelta.fase) ? '' : undefined} style={{ background: mallaCss(PALETAS.brasa[tema]) }} aria-hidden>
        <span className="a-plastico-chip" />
        <Ico icon={SmartphoneNfcIcon} size={22} className="absolute top-4 right-4 opacity-80" />
        <span className="absolute bottom-4 left-5 text-[0.8125rem] font-medium tracking-[0.18em] opacity-85">•••• 4821</span>
      </div>
      <EstadoVuelta
        dicho={dicho}
        clave={`${conOtra ?? vuelta.fase}-${vuelta.intento}`}
        delante={vuelta.fase === 'fallo' && conOtra === undefined ? <Ico icon={Alert02Icon} size={20} /> : undefined}
        accion={
          alNoPaso ? (
            <Boton tono="secundario" talla="chico" aria-haspopup="dialog" onClick={alNoPaso}>
              ¿No pasó?
            </Boton>
          ) : (
            alDejar && (
              <Boton tono="secundario" talla="chico" onClick={alDejar}>
                Dejarlo por aclarar
              </Boton>
            )
          )
        }
        className="a-vuelta-centro mt-5"
      />
    </div>
  )
}

/** Lo que se dice de la tarjeta: con el motor la terminal está aparte y si pasó lo dice una persona. */
const dice = (v: Vuelta<Cobro, FalloTerminal> & { duda: boolean; porque?: string }) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? diceTarjeta(v) : diceTerminal(v))

function ConTransferencia({ mesa, aPagar }: { mesa: number; aPagar: number }) {
  return (
    <div className="py-1">
      <dl className="a-hundido grid gap-3 rounded-control p-4">
        <Renglon nombre="Beneficiario">
          <span translate="no">{NEGOCIO.nombre}</span>
        </Renglon>
        <Renglon nombre="Cuenta">terminada en 4821</Renglon>
        <Renglon nombre="Referencia">M{mesa}-1940</Renglon>
        <Renglon nombre="Importe" fuerte>
          {mxn(aPagar)}
        </Renglon>
      </dl>
      <p className="a-etiqueta mt-4 text-pretty">Confirma cuando el cliente te enseñe el comprobante y el depósito aparezca en la cuenta.</p>
    </div>
  )
}

// ─── Lo que se ajusta antes de cobrar ───────────────────────────────────────

/**
 * La propina, compacta: las de siempre en el segmentado (el mismo vidrio que la forma de pago) y «Otra» para un
 * porcentaje o un monto propio, que se abre como menú líquido desde su botón. El monto siempre a la vista. `quien`: cobra el
 * mesero y no la elige él; si es la caja, sólo la ve.
 */
function PropinaCompacta({ propina, eligio, consumo, sugeridas, quien, alCambiar }: { propina: Propina; /** La que la mesa eligió en su teléfono. */ eligio: Propina | null; consumo: number; sugeridas: readonly number[]; quien?: 'el cliente' | 'la caja'; alCambiar: (p: Propina) => void }) {
  const persona = usePersona()
  const rapidas = rapidasDe(sugeridas)
  const rapida = propina.modo === 'pct' && rapidas.some((o) => Number(o.value) === propina.valor) ? String(propina.valor) : 'otra'
  const monto = propinaDe(propina, consumo)
  const propia = rapida === 'otra'
  const dijo = eligio && `Eligió ${eligio.modo === 'pct' ? pctTexto(eligio.valor) : mxn(eligio.valor)}`
  // En el teléfono, el segmentado mediano: «Sin propina · 10 · 15 · 20 %» cabe hasta en 360 px.
  const chico = useMedia('(max-width: 639.98px)')
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="a-etiqueta">
          {quien && !eligio ? `Propina · la elige ${quien}` : 'Propina'}
          {eligio && (
            <>
              <span aria-hidden> · </span>
              {quien === 'la caja' || (eligio.modo === propina.modo && eligio.valor === propina.valor) ? (
                <span className="text-tinta">{dijo}</span>
              ) : (
                <button type="button" aria-label={`${dijo}. Usar esta propina`} onClick={() => alCambiar(eligio)} className="relative cursor-pointer rounded-control text-tinta underline decoration-1 underline-offset-4 outline-offset-4 after:absolute after:-inset-3.5">
                  {dijo}
                </button>
              )}
            </>
          )}
        </h2>
        <p className="text-[0.9375rem] text-suave tabular-nums">
          {propina.modo === 'monto' && <span>{pctTexto(pctDe(propina, consumo))} · </span>}
          <span key={monto} className="a-brinca inline-block font-medium text-tinta">
            {mxn(monto)}
          </span>
        </p>
      </div>
      {quien !== 'la caja' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {/* Con una propina propia, ninguna de las rápidas queda elegida. */}
          <Segmentado etiqueta="Propina rápida" opciones={rapidas} valor={rapida} alCambiar={(v) => alCambiar({ modo: 'pct', valor: Number(v) })} talla={chico ? 'md' : 'lg'} />
          <OtraCifra
            titulo="Otra propina"
            nota={`Consumo ${mxn(consumo)}`}
            modos={[
              { id: 'pct', nombre: 'Porcentaje', unidad: 'porcentaje', tope: 100, pasado: 'Hasta 100 %', equivale: (v) => mxn(propinaDe({ modo: 'pct', valor: v }, consumo)), teclado: 'Porcentaje de propina' },
              { id: 'monto', nombre: 'Monto', unidad: 'pesos', tope: consumo, pasado: 'Más que el consumo', equivale: (v) => pctTexto(pctDe({ modo: 'monto', valor: v }, consumo)), teclado: 'Monto de propina' },
            ]}
            actual={propina}
            propia={propia}
            etiqueta={propia ? (propina.modo === 'pct' ? pctTexto(propina.valor) : mxn0(propina.valor)) : 'Otra'}
            nombre={propia ? `Propina propia: ${propina.modo === 'pct' ? pctTexto(propina.valor) : mxn0(propina.valor)}. Cambiarla` : 'Otra propina'}
            accion="Usar esta propina"
            alUsar={(modo, valor) => alCambiar({ modo: modo as Propina['modo'], valor })}
            pie={
              persona?.rol === 'duena' && (
                <BotonEnlace a="ventas-y-cobro" tono="fantasma" talla="chico">
                  Cambiar porcentajes
                </BotonEnlace>
              )
            }
            className="max-sm:w-full"
          />
        </div>
      )}
    </div>
  )
}

/** Las líneas de la cuenta agrupadas como la carta (entradas, brasa, mar…), cada grupo con su filo de color. */
function gruposDe(lineas: readonly Linea[]) {
  return CATEGORIAS.map((c) => ({ ...c, lineas: lineas.filter((l) => platilloDe(l.platillo).categoria === c.id) })).filter((g) => g.lineas.length > 0)
}

/**
 * La cuenta, compacta: cuántos platillos y cuánto, y un botón que se vuelve la cuenta entera (menú líquido) con las
 * líneas por sección, en su propia zona que se desplaza, y el desglose.
 */
function CuentaResumen({
  mesa,
  lineas,
  previo,
  bruto,
  descuento,
  rebaja,
  consumo,
  partido,
  conPropina,
  propina,
  montoPropina,
  total,
  anticipo,
  sinEnviar,
  alDescontar,
}: {
  mesa: number
  lineas: readonly Linea[]
  previo: number
  /** Lo consumido a precio de carta; `consumo` ya trae el descuento restado y, si va aparte, el IVA. */
  bruto: number
  descuento?: Descuento
  rebaja: number
  consumo: number
  /** Con IVA, cómo se parte el consumo. */
  partido: Desglose | null
  /** El negocio la ofrece, o la cuenta ya la trae. */
  conPropina: boolean
  propina: Propina
  montoPropina: number
  total: number
  /** Lo que ya pagó al reservar. */
  anticipo: number
  sinEnviar: number
  /** Sin él, el negocio no hace descuentos. */
  alDescontar?: () => void
}) {
  const grupos = useMemo(() => gruposDe(lineas), [lineas])
  const platillos = piezasDe(lineas)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h2 className="a-etiqueta">La cuenta</h2>
        <p className="mt-1 text-[0.9375rem]">
          <span className="font-medium tabular-nums">{platillos}</span> {platillos === 1 ? 'platillo' : 'platillos'}
          {previo > 0 && <span className="text-suave"> y rondas anteriores</span>}
          <span className="text-suave"> · </span>
          <span className="tabular-nums">{mxn(consumo)}</span>
        </p>
        {descuento && (
          <p key={`${descuento.tipo}${descuento.valor}`} className="a-cambia a-etiqueta mt-1 tabular-nums">
            Descuento de {nombreDescuento(descuento)} · {descuento.motivo}
          </p>
        )}
        {sinEnviar > 0 && (
          <Estado tono="alerta" className="mt-1.5">
            {sinEnviar === 1 ? '1 pieza' : `${sinEnviar} piezas`} sin enviar a cocina
          </Estado>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {alDescontar && (
          <Boton tono="secundario" talla="chico" antes={Discount01Icon} aria-haspopup="dialog" onClick={alDescontar}>
            {descuento ? 'Cambiar descuento' : 'Descuento'}
          </Boton>
        )}
      <Desplegable>
        <DesplegableBoton talla="chico" icono={Invoice01Icon}>
          Ver la cuenta
        </DesplegableBoton>
        <DesplegableCaja sobre="edge" align="end" className="a-cuenta-caja a-velo-denso" style={vars({ '--a-ancho': '25rem' })}>
          <div className="flex items-baseline justify-between gap-3 px-1">
            <DesplegableTitulo>La cuenta</DesplegableTitulo>
            <DesplegableNota>
              {nombreDeMesa(mesa)} · {platillos} {platillos === 1 ? 'platillo' : 'platillos'}
            </DesplegableNota>
          </div>
          <div className="a-desplegable-cuerpo a-desliza px-1">
            <ul>
              {previo > 0 && (
                <li className="flex items-baseline justify-between gap-3 pb-2 text-[0.875rem] text-suave">
                  <span>Rondas anteriores</span>
                  <span className="tabular-nums">{mxn(previo)}</span>
                </li>
              )}
              {grupos.map((g) => (
                <li key={g.id} data-categoria={g.id}>
                  <p className="a-grupo-cab a-etiqueta">{g.nombre}</p>
                  <ul className="divide-y divide-raya">
                    {g.lineas.map((l) => {
                      const detalle = resumenDe(l)
                      return (
                        <li key={l.id} className="flex items-baseline gap-3 py-2.5 text-[0.875rem]">
                          <span className="w-7 shrink-0 text-suave tabular-nums">{l.cantidad} ×</span>
                          <span className="min-w-0 flex-1">
                            <span className={cx('block text-pretty', !l.enviada && 'font-medium')}>{platilloDe(l.platillo).nombre}</span>
                            {detalle && <span className="a-etiqueta mt-0.5 block">{detalle}</span>}
                          </span>
                          {l.cortesia ? <span className="text-suave">Cortesía</span> : <span className="tabular-nums">{mxn(importeDe(l))}</span>}
                        </li>
                      )
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          <dl className="grid gap-1.5 border-t border-raya px-1 pt-3.5">
            {descuento && (
              <>
                <Renglon nombre="Consumo">{mxn(bruto)}</Renglon>
                <Renglon nombre={`Descuento ${nombreDescuento(descuento)} · ${descuento.motivo}`}>−{mxn(rebaja)}</Renglon>
              </>
            )}
            {partido ? (
              <>
                <Renglon nombre="Subtotal">{mxn(partido.subtotal)}</Renglon>
                <Renglon nombre={nombreDelIva(partido.ivaPuntos)}>{mxn(partido.iva)}</Renglon>
              </>
            ) : (
              // Entre un descuento y una propina, de cuánto sale la propina.
              descuento && montoPropina > 0 && <Renglon nombre="Subtotal">{mxn(consumo)}</Renglon>
            )}
            {conPropina && <Renglon nombre={`Propina ${pctTexto(pctDe(propina, consumo))}`}>{mxn(montoPropina)}</Renglon>}
            <div className="mt-1">
              <Renglon nombre="Total" fuerte>
                {mxn(total)}
              </Renglon>
            </div>
            {anticipo > 0 && (
              <>
                <Renglon nombre="Anticipo">−{mxn(anticipo)}</Renglon>
                <Renglon nombre="Por pagar">{mxn(total - anticipo)}</Renglon>
              </>
            )}
          </dl>
        </DesplegableCaja>
      </Desplegable>
      </div>
    </div>
  )
}

// ─── El momento de éxito ────────────────────────────────────────────────────

function Exito({ recibo }: { recibo: Recibo }) {
  const bolsa = usePedidos().find((p) => cuentaDe(p) === recibo.mesa)
  // Al entregarla ya no está en la repisa: el recibo la sigue nombrando mientras se va.
  const ultima = useRef(bolsa)
  if (bolsa) ultima.current = bolsa
  const llevar = ultima.current
  const titulo = useRef<HTMLHeadingElement>(null)
  // La impresora de la barra: el ticket sale debajo de la tarjeta, de su ranura (ui/impresion.tsx).
  const impresora = useImpresora()
  const imprimiendo = impresora.ocupada
  const [cancela, setCancela] = useState(false)
  const marca = useRef<HTMLSpanElement>(null)
  // La fila de acciones («Volver al mapa»): al seguir el ticket que sale, la página no la sube más allá del borde.
  const acciones = useRef<HTMLDivElement>(null)
  const viene = Boolean(recibo.desde)
  // Llega de la escena del cobro: la palomita sigue donde estaba y sube a su lugar con un resorte (FLIP).
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    const el = marca.current
    if (!el || !recibo.desde) return
    const r = el.getBoundingClientRect()
    const { curva, ms } = resorteCss(RESORTES.firme)
    const vuelo = el.animate([{ transform: `translate(${recibo.desde.x - (r.left + r.width / 2)}px, ${recibo.desde.y - (r.top + r.height / 2)}px)` }, { transform: 'none' }], { duration: ms, easing: curva })
    return () => vuelo.cancel()
  }, [recibo.desde])
  // El foco aterriza en el encabezado del recibo (lo anuncia el lector de pantalla).
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [])
  // «Enviar por WhatsApp» abre la hoja de compartir del teléfono con el ticket (site/compartir.ts), que se prepara
  // aquí, antes del toque. Donde no hay hoja de compartir (una computadora sin ella) es un envío de ejemplo con su
  // ida y vuelta (ui/boton-envio.tsx): el botón dice cuándo llegó o que no salió.
  const paraCompartir = useRef<ShareData | null>(null)
  useEffect(() => {
    if (!sePuedeCompartir()) return
    let vivo = true
    void ticketParaCompartir(recibo.ticket).then((d) => vivo && (paraCompartir.current = d))
    return () => void (vivo = false)
  }, [recibo.ticket])
  // Con hoja de compartir, el envío es del teléfono: aquí sólo se sabe si la persona lo compartió.
  const compartirTicket = (e: MouseEvent<HTMLButtonElement>) => {
    const desde = e.currentTarget
    void compartir(paraCompartir.current ?? { title: `Ticket ${recibo.folio}`, text: textoDeTicket(recibo.ticket) }).then((r) => {
      if (r !== 'compartido') return
      momento('enviado', { desde })
      avisar({ titulo: 'Ticket compartido', detalle: [recibo.folio, mesaDelPapel(recibo), recibo.cliente?.nombre].filter(Boolean).join(' · '), icono: WhatsappIcon })
    })
  }
  /** Con el motor: se da por entregada cuando el servidor lo sabe. */
  const entregar = async (boton: HTMLElement) => {
    if (!llevar) return
    const quitar = await entregarBolsa(llevar)
    momento('servida', { desde: boton })
    avisar({ titulo: `${comoSeLlama(llevar)} se llevó su pedido`, tono: 'bien', icono: Tick02Icon })
    navegar('para-llevar', boton)
    quitar()
  }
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
      {/* Si viene de la escena, la palomita va fuera de la entrada escalonada: ya está a la vista. */}
      {viene && palomita}
      <Suelta i={0}>
        {!viene && palomita}
        <p className={cx('a-etiqueta', 'mt-7')} role="status">
          {llevar ? comoSeLlama(llevar) : mesaDelPapel(recibo)} {recibo.abierta ? 'sigue abierta' : llevar ? '· pagado' : 'cobrada'}
          {recibo.folio && ` · folio ${recibo.folio}`}
          {recibo.cliente && <> · {recibo.cliente.nombre}</>}
        </p>
        <h1 ref={titulo} tabIndex={-1} className="sr-only">
          Cobro completado
        </h1>
        <Cifra valor={recibo.total} decimales={2} prefijo="$" lectura={mxn(recibo.total)} className="mt-2 text-[clamp(3.5rem,11vw,7.5rem)]" />
        {recibo.anticipo > 0 && (
          <p className="mt-2 text-[0.9375rem] text-pretty text-suave tabular-nums">
            Anticipo {mxn(recibo.anticipo)} · {recibo.total > recibo.anticipo ? `se cobraron ${mxn(recibo.total - recibo.anticipo)}` : 'no se cobró nada más'}
          </p>
        )}
        {recibo.sobra > 0 && (
          <Estado tono="alerta" className="mt-1.5">
            Sobraron {mxn(recibo.sobra)} del anticipo: lo resuelve gerencia
          </Estado>
        )}
      </Suelta>
      <Tarjeta i={1} hueco="mt-9" className="p-6 text-left sm:p-7">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <div>
            <dt className="a-etiqueta">Forma de pago</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium">{recibo.anticipo > 0 && recibo.total <= recibo.anticipo ? 'Anticipo' : (recibo.conQue ?? (recibo.partes > 1 ? `${recibo.partes} partes` : METODOS[recibo.metodo].nombre))}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Propina</dt>
            <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{mxn(recibo.propina)}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">Cambio</dt>
            <dd className={cx('mt-1 text-[0.9375rem] font-medium tabular-nums', recibo.cambio > 0 && 'text-bien')}>{recibo.cambio > 0 ? mxn(recibo.cambio) : 'Sin cambio'}</dd>
          </div>
          <div>
            <dt className="a-etiqueta">{recibo.falta > 0 ? 'Falta' : llevar ? 'Bolsa' : 'Mesa'}</dt>
            <dd className={cx('mt-1 text-[0.9375rem] font-medium tabular-nums', recibo.abierta && 'text-alerta')}>{recibo.falta > 0 ? mxn(recibo.falta) : recibo.abierta ? 'Sigue abierta' : !llevar ? 'Por limpiar' : estaLista(llevar) ? 'Lista para entregar' : 'En cocina'}</dd>
          </div>
        </dl>
        <div ref={acciones} className="mt-7 flex flex-wrap items-center gap-3 border-t border-raya pt-6">
          {llevar && !recibo.abierta && estaLista(llevar) ? (
            // Ya pagó y ya está cerrada: se le da aquí mismo, sin ir a buscarla.
            <Boton
              antes={Tick02Icon}
              onClick={(e) => {
                if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return void entregar(e.currentTarget)
                momento('servida', { desde: e.currentTarget })
                const deshacer = sacarPedido(llevar.id)
                avisar({ titulo: `${comoSeLlama(llevar)} se llevó su pedido`, tono: 'bien', icono: Tick02Icon, accion: { texto: 'Deshacer', alHacer: deshacer } })
                navegar('para-llevar', e.currentTarget)
              }}
            >
              Entregar
            </Boton>
          ) : (
            <BotonEnlace a={llevar ? 'para-llevar' : 'mesas'} icono={ArrowRight01Icon}>
              {llevar ? 'Volver a las bolsas' : 'Volver al mapa'}
            </BotonEnlace>
          )}
          {!recibo.abierta && hayFrecuentes().enCobrar && <TarjetaAlCobrar folio={recibo.suTarjeta?.cuenta ?? recibo.folio} suma={recibo.suTarjeta?.suma} />}
          <Boton
            tono="secundario"
            antes={PrinterIcon}
            disabled={imprimiendo}
            aria-busy={imprimiendo || undefined}
            onClick={() => impresora.imprimir(trabajoNuevo(msDeImpresion(renglonesDe(partesDeTicket(recibo.ticket))), { ...papelesDeTicket(recibo.ticket), veces: impresora.fase === 'impreso' ? 1 : ajustesPapel().copias.ticket }))}
          >
            {impresora.fase === 'impreso' && impresora.vistaLista ? 'Reimprimir ticket' : 'Imprimir ticket'}
          </Boton>
          {sePuedeCompartir() ? (
            <Boton tono="fantasma" antes={WhatsappIcon} onClick={compartirTicket}>
              Enviar por WhatsApp
            </Boton>
          ) : typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? null : ( // Ese envío es de ejemplo: con el motor no se dice «Enviado» sin mandarlo.
            <BotonEnvio tono="fantasma" icono={WhatsappIcon} clase="ticket" que={recibo.cliente ? `el ticket de ${recibo.cliente.nombre}` : `el ticket ${recibo.folio}`}>
              {recibo.cliente ? `Enviar al ${recibo.cliente.telefono}` : 'Enviar por WhatsApp'}
            </BotonEnvio>
          )}
          {recibo.cuenta && (
            <Boton tono="fantasma" aria-haspopup="dialog" onClick={() => setCancela(true)}>
              Cancelar este cobro
            </Boton>
          )}
        </div>
      </Tarjeta>
      {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && recibo.cuenta && (
        <HojaCancelarCobro
          abierta={cancela}
          alCerrar={() => setCancela(false)}
          alHacer={() => {
            setCancela(false)
            navegar(llevar ? 'para-llevar' : 'mesas')
          }}
          cuentaId={recibo.cuenta.id}
          dice={laMesa(recibo.mesa)}
          centavos={recibo.cuenta.centavos}
          pagos={recibo.cuenta.pagos}
          renglones={recibo.cuenta.renglones}
          texto={recibo.cuenta.centavos ? 'Se devuelve por donde se cobró, con su propina, y la cuenta queda cancelada. Si fue con tarjeta, cancélala también en la terminal.' : 'No se cobró nada, así que no se devuelve dinero. La cuenta queda cancelada y, si usó un premio, vuelve a su tarjeta.'}
        />
      )}
      {impresora.fase !== 'lista' && <Impresion control={impresora} etiqueta={`Ticket ${recibo.folio}`} papel={<PapelTicket t={recibo.ticket} />} tope={acciones} className="mt-8" />}
    </div>
  )
}

// ─── La pantalla ────────────────────────────────────────────────────────────

export default function Cobrar() {
  const s = useSesion()
  return s.mesas.some((m) => m.n === s.mesa) ? <ConMesa /> : <SinMesas donde="Cobrar" />
}

function ConMesa() {
  const s = useSesion()
  // La que se está cobrando no cambia hasta terminar, aunque la muden.
  const mesa = s.mesas.find((m) => m.n === (s.cobrando?.mesa ?? s.mesa))!
  const [recibo, setRecibo] = useState<Recibo | null>(null)
  // El fondo celebra: se funde a la paleta lima mientras dura el recibo. Al dejarlo, el cobro terminó.
  useEffect(() => {
    if (!recibo) return
    asomar('lima')
    return () => {
      asomar(null)
      soltarCobro()
    }
  }, [recibo])

  // Sin una caja abierta hoy no se cobra. «Abrir caja» se queda a la vista hasta «Empezar a cobrar».
  const [cajas, setCajas] = useState(false)
  const caja = cajaQueCobra(s)
  if (caja === null && !recibo && !cajas) setCajas(true)
  useEffect(() => {
    if (caja !== null && !cajas) usarCaja(caja)
  }, [caja, cajas])

  const seSabe = useVentaSeSabe()
  if (recibo) return <Exito recibo={recibo} />
  if (caja === null || cajas) return <AbrirCaja donde="cobrar" alSeguir={() => setCajas(false)} />
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__ && !seSabe) return <Llegando />

  // Con algo pedido, aunque un descuento o las cortesías la dejen en cero: esa cuenta también se cierra. Y la que ya pagó una parte, aunque
  // después se haya cancelado todo; y la que tiene una tarjeta en la terminal.
  if (s.cobrando || cobroPorSaberse(s, mesa.n) || (enServicio(mesa.estado) && cuentaAbierta(s, mesa.n))) return <Cuenta key={s.cobrando?.desde ?? mesa.n} n={mesa.n} alTerminar={setRecibo} />

  const porCobrar = s.mesas.filter((m) => esperaCobro(estadoVisual(m)))
  return (
    <>
      <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
        <p className="a-etiqueta">Cobrar</p>
        <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">{nombreDeMesa(mesa.n)}</h1>
      </Suelta>
      <Tarjeta i={1} className="grid place-items-center px-6 py-14 text-center">
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-hundido text-suave">
          <Ico icon={Invoice01Icon} size={24} />
        </span>
        <h2 className="mt-5 text-[1.5rem] font-light tracking-[-0.03em] text-balance">No hay nada que cobrar en {laMesa(mesa.n)}</h2>
        <p className="a-etiqueta mt-2 max-w-[44ch] text-pretty">{porCobrar.length ? 'Estas mesas ya pidieron la cuenta:' : 'Ninguna mesa ha pedido la cuenta. Puedes cobrar cualquiera que tenga consumo.'}</p>
        {porCobrar.length > 0 && (
          <ul className="mt-5 flex flex-wrap justify-center gap-2">
            {porCobrar.map((m) => (
              <li key={m.n}>
                <Boton tono="secundario" onClick={() => elegirMesa(m.n)}>
                  {nombreDeMesa(m.n)}
                  <span className="font-normal text-suave tabular-nums">{mxn0(consumoDe(s, m.n))}</span>
                </Boton>
              </li>
            ))}
          </ul>
        )}
        <CambiarMesa className="mt-4">Elegir otra mesa</CambiarMesa>
      </Tarjeta>
    </>
  )
}

/** Sólo con el motor: todavía no se sabe con qué se paga aquí ni qué propina sale puesta. */
function Llegando() {
  return (
    <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
      <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Cobrar</h1>
      <p className="a-etiqueta mt-3" role="status">
        Esperando al servidor…
      </p>
    </Suelta>
  )
}

/** La cuenta de la mesa que se atiende: propina, partes, forma de pago y el desglose. */
function Cuenta({ n, alTerminar }: { n: number; alTerminar: (r: Recibo) => void }) {
  const ahora = useSesion()
  // Lo que se está cobrando (site/cobro.ts). Mientras, la cuenta se ve como estaba al tocar «Cobrar»: lo que entre después,
  // de un teléfono o de otra ventana, se cuenta al terminar. Lo que va en la terminal de tarjeta vive en la sesión, con su mesa
  // (site/en-terminal.ts): el cobro va y vuelve, sólo cuenta cuando ella contesta «aprobado», y si se salen aquí se retoma.
  const terminal = useTerminal(n, ahora.enTerminal)
  const [aqui, setToma] = useState<Toma | null>(null)
  const toma = cobroPorSaberse(ahora, n)?.toma ?? aqui
  const s = toma?.s ?? ahora
  const mesa = s.mesas.find((m) => m.n === (toma?.mesa ?? n))!
  const llevar = usePedidos().find((p) => cuentaDe(p) === mesa.n)
  const { formaPago } = usePrefs()
  // Con qué se paga, qué propina se ofrece y cuál sale puesta, si se divide y con cuál empieza: Ventas y cobro.
  const venta = useVentaGuardada()
  const rol = usePersona()?.rol
  const mesero = rol === 'mesero'
  const formas = venta.formasDePago
  const [tocada, setMetodo] = useState<Metodo>(terminal.fase === 'quieta' ? formas[0] : 'tarjeta')
  // Lo que se elige antes de cobrar: la propina, y dividir parejo o cada quien lo suyo. Al cobrar la primera parte se queda
  // en la sesión, con la mesa (site/cobro.ts).
  // La propina que la mesa elige en su teléfono llega puesta, también con la cuenta ya abierta aquí. En cuanto alguien la
  // cambia en la caja, manda la de la caja.
  const enSuTelefono = usePropinaDelPortal(mesa.n)
  const eligio = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? propinaElegida(s, mesa.n) : enSuTelefono
  /** Con la que se empieza si la mesa no eligió otra: la que el negocio dejó puesta al abrir esta cuenta aquí. Una bolsa, sin propina: nadie atendió la mesa. Si el anticipo ya la pagó, tampoco: queda en cero y se puede poner. */
  const laDeSiempre = ({ propina }: typeof venta): Propina => ({ modo: 'pct', valor: (!esDeLlevar(n) && !(s.anticipos?.[mesa.n] && consumoDe(s, mesa.n) === 0) && propina.activa && propina.puesta) || 0 })
  const [deSiempre, ponerDeSiempre] = useState(() => laDeSiempre(venta))
  const [elegido, setElegido] = useState<Omit<Ajuste, 'propina'> & { propina: Propina | null }>(terminal.toma?.cobro.ajuste ?? { propina: null, partes: 1, modo: venta.alDividir, reparto: {} })
  const elegir = (cambio: Partial<Ajuste>) => setElegido((e) => ({ ...e, ...cambio }))
  const ajuste = useMemo((): Ajuste => toma?.cobro.ajuste ?? { ...elegido, propina: elegido.propina ?? eligio ?? deSiempre }, [toma, elegido, eligio, deSiempre])
  const [hoja, setHoja] = useState<'descuento' | 'cliente' | 'repartir' | 'pagos' | 'agregar' | null>(null)
  /** Con un cobro del que no se sabe: la forma de pago que tocaron, mientras se pregunta si pasó. */
  const [pregunta, setPregunta] = useState<Metodo | null>(null)
  const [escrito, setEscrito] = useState('')
  /** Con varias formas: cuánto va con la elegida. `null`: todo lo que falta. De vuelta con una tarjeta que no pasó, sigue siendo lo que se iba a cobrar con ella. */
  const [solo, setSolo] = useState<number | null>(terminal.toma?.cobro.queda === undefined ? null : terminal.toma.cobro.aPagar)

  // El cobro continuo: la fase de la escena, lo que se anuncia y de dónde sale la palomita que recibe el recibo.
  const { fase, correr, reiniciar } = useGuion()
  const [aviso, setAviso] = useState('')
  // Lo que no pasó (la tarjeta rechazada, la terminal que no contesta) se dice como alerta, en su propia región.
  const [alerta, setAlerta] = useState('')
  const [contar, setContar] = useState(false)
  const [foto, setFoto] = useState({ recibido: 0, cambio: 0 })
  const discoRef = useRef<HTMLDivElement>(null)
  const enEscena = useRef(false)
  const entrega = useRef(false)
  // Sólo con el motor: el cobro que se mandó y no ha contestado, o del que no se supo. Repetirlo es el mismo.
  const [enCaja, setEnCaja] = useState<'va' | 'nose' | null>(null)
  const ocupado = terminal.ocupada || fase !== 'reposo' || enCaja === 'va'
  /** La terminal está aparte: falta que quien cobra diga si pasó. */
  const diSiPaso = terminal.aMano && terminal.fase === 'recibido'
  /** Hay un cobro con dinero de por medio: no se cambia con qué se paga hasta saber cómo quedó. */
  const esperaEse = enCaja === 'nose' || (terminal.fase === 'fallo' && yaCobro(terminal))

  const completo = useMemo(() => cobroDe(s, mesa.n, ajuste), [s, mesa.n, ajuste])
  const cobro = useMemo(() => toma?.cobro ?? pagaSolo(completo, solo), [toma, completo, solo])
  const { cuenta: consumo, montoPropina, total, montos, pagadas, falta, sigue, aPagar, ultima } = cobro
  const { propina, partes, modo, reparto } = completo.ajuste
  /** Lo que ya pagaron de esta cuenta. */
  const entregas = partesPagadas(s, mesa.n).map((p) => ({ metodo: p.metodo, monto: centavos(p.total + p.propina) }))
  /** El anticipo de su reserva pagó todo: aquí no se cobra nada, sólo se cierra. */
  const pagoTodo = cobro.anticipo > 0 && aPagar === 0
  const metodo: Metodo = toma?.metodo ?? (pagoTodo ? 'efectivo' : formas.includes(tocada) ? tocada : formas[0])
  /**
   * La tarjeta se anota de un toque, como la transferencia: «Cobro con terminal» está apagado (Ventas y cobro). Lo que se quedó en la
   * terminal de cuando estaba encendido se resuelve antes, como siempre.
   */
  const deUnToque = typeof __MOTOR__ !== 'undefined' && __MOTOR__ && metodo === 'tarjeta' && (enCaja !== null || (!venta.cobroConTerminal && terminal.fase === 'quieta'))
  const bruto = brutoDe(s, mesa.n)
  const descuento = s.descuentos[mesa.n]
  const montoDescuento = descuentoDe(s, mesa.n)
  const partido = desgloseDe(consumo, ivaDe(s, mesa.n))
  /** El IVA que se suma a lo de la carta. Si ya venía en el precio, nada. */
  const ivaAparte = centavos(consumo - bruto + montoDescuento)
  // Apagadas no se ofrecen. Lo que una cuenta ya trae, o la mesa ya eligió, se termina.
  const conPropina = venta.propina.activa || !!eligio || montoPropina > 0
  const sePuedeDividir = venta.dividir || partes > 1
  const cliente = useClienteDeMesa(mesa.n, toma?.s)
  const lineas = lineasDe(s, mesa.n)
  const previo = s.previo[mesa.n] ?? 0
  const sinEnviar = piezasDe(lineas.filter((l) => !l.enviada))
  const porPlatillo = partes > 1 && modo === 'platillos'
  // Lo tecleado antes de que el anticipo cubriera todo no es dinero que entregaron.
  const recibido = pagoTodo ? 0 : Number(escrito || 0)
  const alcanza = metodo !== 'efectivo' || recibido >= aPagar - 0.004
  // Con una parte cobrada la cuenta sigue abierta en la sesión: ya no se le cambia la propina ni la división.
  const empezada = cobroAbierto(s, mesa.n) !== undefined
  /** Con algo cobrado o cobrándose, la cuenta ya no se ajusta ni se cambia de mesa. Con el motor, si cambió después de un pago, lo que falta se puede volver a dividir. */
  const fija = (empezada && !cobro.motor?.suelta) || ocupado || !!toma
  const cambioDe = metodo === 'efectivo' ? Math.max(0, centavos(recibido - aPagar)) : 0
  const billetes = useBilletes({ recibido, cambio: cambioDe, alRecibir: (monto) => setEscrito(monto ? String(monto) : '') })
  /** «Quédese con el cambio»: la propina crece lo que sobra, con el mismo tope que una escrita a mano. */
  const sePuedeDejar = cambioDe > 0 && partes === 1 && cobro.queda === undefined && centavos(montoPropina + cambioDe) <= consumo
  const dejarCambio = () => {
    const antes = elegido.propina
    elegir({ propina: { modo: 'monto', valor: centavos(montoPropina + cambioDe) } })
    momento('opcion')
    avisar({ titulo: `${mxn(cambioDe)} más de propina`, detalle: 'Se queda el cambio', icono: Tick02Icon, accion: { texto: 'Deshacer', alHacer: () => setElegido((e) => ({ ...e, propina: antes })) } })
  }

  // Lo que nadie ha mandado a cocina se decide antes de cobrar (ui/cobro/nadie-lo-mando.tsx). `exacto`: iban a cobrar el efectivo justo.
  const [nadie, setNadie] = useState<{ exacto: boolean } | null>(null)
  /** Lo que se acabó y se decidió dejar en la cuenta. */
  const [dejados, setDejados] = useState<readonly string[]>([])
  const carta = useCarta()
  const exactoAqui = nadie?.exacto ?? false
  const decide = useMemo((): PorDecidir => {
    // Con el motor lo que se acabó no se puede quedar sin mandar: se quita.
    const pagaron = !(typeof __MOTOR__ !== 'undefined' && __MOTOR__) && hayDinero(s, mesa.n)
    const seAcabo = (l: Linea) => !!platilloDe(l.platillo).agotado
    const todas = porMandar(s, mesa.n, cobro).filter((l) => !(seAcabo(l) && dejados.includes(l.id)))
    const van = todas.filter((l) => !seAcabo(l))
    // Primero lo que sí puede salir. Lo que se acabó y ya tiene dinero de por medio se pregunta aparte.
    const estas = van.length && pagaron ? van : todas
    const sigue = estas.length < todas.length
    const cobra = (monto: number) => ({ monto, cobra: !sigue && (monto > 0 || empezada) && (metodo !== 'efectivo' || exactoAqui || recibido >= monto - 0.004) })
    const sin = (quitan: readonly Linea[]) => cobra(quitan.length ? pagaSolo(cobroSin(s, mesa.n, cobro, quitan.map((l) => l.id)), solo).aPagar : aPagar)
    return { lineas: estas, quienes: nadie ? deQuienes(mesa.n) : undefined, seAcabo: !van.length, sigue, pagaron, si: sin(pagaron ? [] : estas.filter(seAcabo)), sin: sin(estas) }
    // `carta`: lo que se acaba con la cuenta abierta cambia lo que se puede hacer.
  }, [s, mesa.n, cobro, solo, dejados, empezada, metodo, nadie, exactoAqui, recibido, aPagar, carta])
  const faltaDecidir = !toma && decide.lineas.length > 0
  /** Ya se decidió: se cobra lo que decía el botón, con la cuenta ya cambiada. */
  const [sigueCon, setSigueCon] = useState<(PorDecidir['si'] & { exacto: boolean }) | null>(null)
  const decidio = (que: PorDecidir['si'], hace: () => void) => {
    hace()
    // Falta decidir lo que se acabó y ya estaba cobrado: se queda abierta y pregunta eso.
    if (decide.sigue) return
    setNadie(null)
    if (exactoAqui && metodo === 'efectivo') setEscrito(String(que.monto))
    setSigueCon({ ...que, exacto: exactoAqui })
  }
  const ids = decide.lineas.map((l) => l.id)

  // El fondo se funde a una paleta por método mientras se cobra y a la lima al confirmar. Si el usuario fijó
  // una paleta en los ajustes, `asomar` no cambia nada. Al salir de la pantalla a media secuencia, se devuelve.
  useEffect(() => {
    if (fase === 'reposo') return
    asomar(fase === 'pliega' || fase === 'listo' || fase === 'sale' ? PALETA_COBRO.exito : PALETA_COBRO[metodo])
  }, [fase, metodo])
  // El cobro suena en el mismo cuadro en que la escena se pliega en la palomita (antes de pintar), y su paleta llega
  // al fondo desde ahí (fondo/reaccion.ts).
  useLayoutEffect(() => {
    if (fase === 'pliega') momento('cobro', { desde: discoRef.current })
  }, [fase])
  useEffect(
    () => () => {
      if (!entrega.current) asomar(null)
    },
    [],
  )
  // Lo que dice el lector de pantalla en cada paso.
  useEffect(() => {
    if (metodo === 'tarjeta' && !deUnToque && fase !== 'pliega') return // Con tarjeta lo va diciendo la terminal (más abajo).
    if (fase === 'entra') setAviso(deUnToque ? DE_UN_TOQUE.anotando : metodo === 'transferencia' ? 'Esperando la transferencia…' : `Efectivo recibido: ${mxn(foto.recibido)}`)
    else if (fase === 'cambio') setAviso(`Cambio: ${mxn(foto.cambio)}`)
    else if (fase === 'pliega') setAviso('Pago confirmado')
  }, [fase, metodo, foto, deUnToque])

  // El pago que ya se recibió: si se van de la pantalla antes de que acabe la escena, se anota igual. El de tarjeta lo cuida la terminal.
  const recibida = useRef<Toma | null>(null)
  const soltar = () => {
    setToma(null)
    soltarCobro()
  }
  const seFue = useRef(false)
  useEffect(() => {
    seFue.current = false
    return () => void (seFue.current = true)
  }, [])
  useEffect(
    () => () => {
      if (recibida.current) avisarCobrado(recibida.current.cobro, terminarCobro(recibida.current))
      if (!entrega.current) soltarCobro()
    },
    [],
  )
  /** La cuenta que se cobraba con tarjeta ya no está. Lo aprobado queda por aclarar (site/en-terminal.ts); aquí nada se queda esperando. */
  const sinCuenta = () => {
    enEscena.current = false
    soltar()
    reiniciar()
    asomar(null)
  }
  // Llegó el pago de `t`. Lo que aquí se lee de la cuenta es de cuando se tomó: con una toma, la pantalla no se mueve.
  const cobrar = (t: Toma) => {
    recibida.current = null
    // Con tarjeta se busca por el cobro: la mesa pudo cambiar de número.
    const queda = metodo === 'tarjeta' ? (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? tomarAnotado : anotarCobro)(terminal.trabajo!.id) : terminarCobro(t)
    if (!queda) return sinCuenta()
    terminar(queda)
  }
  /** Ya quedó cobrado: sigue la otra parte, o el recibo. `queda.cuenta`: con el motor, la cuenta como la contestó el servidor. */
  const terminar = (queda: Queda) => {
    const { folio, cuenta } = queda
    // De quién es lo dice la cuenta que se cobró. Si otra caja lo cambió cuando ya iba, aquí no se dice ningún nombre: peor sería el de otro.
    const suyoEs = cuenta?.clienteId === undefined || cuenta.clienteId === cliente?.id ? cliente : null
    const cambio = metodo === 'efectivo' ? centavos(recibido - aPagar) : 0
    // La palomita de la escena (si la hay) es de donde sale la del recibo.
    const caja = enEscena.current ? discoRef.current?.getBoundingClientRect() : undefined
    const desde = caja ? { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 } : undefined
    // Sin escena (calma, animación apagada) el cobro suena aquí; con escena ya sonó al plegarse.
    if (!enEscena.current) momento('cobro')
    enEscena.current = false
    setEscrito('')
    setSolo(null)
    billetes.limpiar()
    if (!ultima && !(cuenta && !queda.abierta)) {
      soltar()
      reiniciar()
      setContar(false)
      asomar(null)
      const pago = cuenta?.pagos.filter((p) => !p.devuelto && p.metodo !== 'anticipo').at(-1)
      const deshacer = typeof __MOTOR__ !== 'undefined' && __MOTOR__ && pago?.sePuedeQuitar === 'toque' ? { accion: { texto: 'Deshacer', alHacer: () => void regresarPago(cuenta!.id, pago) } } : undefined
      if (cobro.queda !== undefined) return void avisar({ titulo: `${METODOS[metodo].nombre}: ${mxn(aPagar)}`, detalle: [`Faltan ${mxn(cobro.queda)}`, cambio > 0 && `cambio ${mxn(cambio)}`].filter(Boolean).join(' · '), icono: Tick02Icon, ...deshacer })
      avisar({ titulo: `Parte ${sigue + 1} de ${partes} cobrada`, detalle: cambio > 0 ? `${mxn(aPagar)} · cambio ${mxn(cambio)}` : mxn(aPagar), icono: Tick02Icon, ...deshacer })
      return
    }
    entrega.current = true
    const comun = { mesa: queda.mesa, ...lugarDe(queda.mesa), mesero: MESEROS[mesa.mesero].corto, fecha: fechaDePapel(), cliente: suyoEs?.nombre }
    const enPartes = partes > 1 ? `${partes} ${porPlatillo ? 'personas' : 'partes'}` : undefined
    const suyo = typeof __MOTOR__ !== 'undefined' && __MOTOR__ && cuenta ? ticketDelCobro(cuenta, comun, enPartes) : undefined
    const ticket: DatosTicket = suyo ?? {
      ...comun,
      folio,
      lineas: [
        ...(previo > 0 ? [{ cant: 1, nombre: 'Rondas anteriores', total: previo }] : []),
        ...lineas.map((l) => ({ cant: l.cantidad, nombre: l.cortesia ? `${nombreDe(l)} (cortesía)` : nombreDe(l), total: importeDe(l), extras: extrasDe(l) })),
      ],
      descuento: descuento && montoDescuento > 0 ? { nombre: `${nombreDescuento(descuento)} · ${descuento.motivo}`, monto: montoDescuento } : undefined,
      ...partido,
      propina: montoPropina,
      propinaPct: pctDe(propina, consumo) / 100,
      total,
      anticipo: cobro.anticipo || undefined,
      pago: { metodo: pagoTodo ? 'Anticipo' : METODOS[metodo].nombre, partes: enPartes },
      cambio: cambio > 0.004 ? cambio : undefined,
      tarjeta: queda.pase && enlaceDeTarjeta(queda.pase),
    }
    const todas = aPagar > 0 ? [...entregas, { metodo, monto: aPagar }] : entregas
    const conQue = new Set(todas.map((e) => e.metodo)).size > 1 ? conQuePago(todas) : undefined
    avisarSiCambio(queda)
    avisarDeSuTarjeta(queda, suyoEs?.nombre)
    alTerminar({ ...(cuenta && !queda.abierta && { cuenta: porCancelar(cuenta) }), ...(cuenta && { suTarjeta: { cuenta: cuenta.id, suma: queda.tarjeta } }), mesa: queda.mesa, ...lugarDe(queda.mesa), abierta: queda.abierta, falta: queda.falta, total: ticket.total, propina: ticket.propina, anticipo: suyo ? (suyo.anticipo ?? 0) : cobro.anticipo, sobra: queda.sobra, metodo, cambio: suyo ? (suyo.cambio ?? 0) : cambio, partes, folio, cliente: suyoEs ? { nombre: suyoEs.nombre, telefono: suyoEs.telefono } : undefined, ticket, desde, conQue })
  }
  /**
   * Con el motor, lo que se cobra de un toque: efectivo, transferencia y la tarjeta sin terminal. La escena empieza al tocar y espera a que el servidor diga que quedó: hasta entonces no hay
   * palomita. El mismo `t` se puede repetir: es el mismo cobro (datos/cobrar-vivo.ts).
   */
  const mandarCobro = async (t: Toma) => {
    if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) {
      const conEscena = animacionActiva('cobro') && !pagoTodo
      setToma(t)
      setEnCaja('va')
      setAlerta('')
      let espera: Promise<unknown> | undefined
      if (conEscena) {
        const { pasos, dura } = aperturaDe(metodo, cambioDe > 0.004, () => setContar(true))
        enEscena.current = true
        setFoto({ recibido, cambio: cambioDe })
        correr(pasos)
        espera = new Promise((listo) => window.setTimeout(listo, dura))
      }
      let queda: Queda
      try {
        queda = await cobrarVivo(t)
      } catch (e) {
        if (seFue.current) throw e
        enEscena.current = false
        reiniciar()
        setContar(false)
        asomar(null)
        momento('error')
        // De lo que no se supo no se suelta nada: sigue siendo ese cobro, y no otro. Si es que no, la cuenta se ve como está ahora.
        setEnCaja(e instanceof SinRespuesta ? 'nose' : null)
        if (!(e instanceof SinRespuesta)) soltar()
        if (esDeGesto(e)) setAlerta(`${e.titulo}. ${e.detalle}`)
        throw e // Lo dice datos/vigia.ts con un aviso.
      }
      if (seFue.current) return avisarCobrado(t.cobro, queda)
      await espera
      // Se fueron mientras acababa la escena.
      if (seFue.current) return avisarCobrado(t.cobro, queda)
      setEnCaja(null)
      if (conEscena) correr(cierre(0, () => alCobrarse.current(queda)))
      else alCobrarse.current(queda)
    }
  }
  // Lo que sigue lo hace el render de ese momento, no el del toque.
  const alCobrarse = useRef(terminar)
  alCobrarse.current = terminar
  // No se supo si pasó, y al volver la conexión ya se sabe: si pasó, se repite el mismo para tener su recibo; si no, se suelta.
  const seSupo = useGesto('cobrar', (typeof __MOTOR__ !== 'undefined' && __MOTOR__ && toma && sobreDe(toma)) || '')?.fase
  useEffect(() => {
    if (enCaja !== 'nose' || !toma || seSupo === 'nose' || seSupo === 'enviando') return
    if (seSupo === undefined) return void mandarCobro(toma)
    setEnCaja(null)
    soltar()
    // Sólo cuando cambia lo que se sabe de ese cobro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enCaja, seSupo])
  // Con el motor, al abrirla se pide como está ahora; lo que se elija aquí se cobra con lo que contestó.
  useEffect(() => {
    if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) {
      const nada = () => undefined // Lo repite datos/vigia.ts, que es quien lo dice.
      let sigue = true
      // Los ajustes con los que se abrió pueden ser los de hace rato: la propina que sale puesta es la que acaba de contestar.
      void traerVenta().then(() => sigue && ponerDeSiempre(laDeSiempre(ventaGuardada())), nada)
      void alDia(n).catch(nada)
      return () => void (sigue = false)
    }
    // Sólo al abrirla: después no brinca sola.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  /** «Cobrar exacto», de un toque y sin ver el monto: no se sabe con qué billetes pagaron. */
  const exacto = useRef(false)
  /** Con tarjeta, y la terminal va con otra mesa. */
  const esperaTurno = metodo === 'tarjeta' && terminal.conOtra !== undefined
  // ¿El botón vuelve a mandar el mismo cobro que no pasó? (Si cambió el monto, es otro cobro.)
  const reintenta = metodo === 'tarjeta' && terminal.fase === 'fallo' && terminal.trabajo?.monto === aPagar
  const otraVez = yaCobro(terminal) ? 'Anotarlo otra vez' : 'Reintentar cobro'
  const siPaso = () => {
    if (animacionActiva('cobro')) enEscena.current = true
    terminal.yaPaso()
  }
  const alCobrar = () => {
    if (diSiPaso) return siPaso()
    if (enCaja === 'nose' && toma) return void mandarCobro(toma)
    // Quién cobra se decide en Ventas y cobro, y pudo cambiar con esta pantalla abierta. Lo que ya va en camino, termina.
    if (!toma) tomarVentaGuardada()
    if (!toma && rol && !puede(rol, 'cobrar')) return
    // La terminal es una: con otro cobro en camino, de ésta o de otra mesa, no recibe éste.
    if (ocupado || esperaTurno) return
    if (faltaDecidir) return setNadie({ exacto: false })
    const t = toma ?? tomarCobro(s, mesa.n, cobro, metodo, cliente?.nombre, metodo === 'efectivo' && venta.anotarBilletes && !pagoTodo && !exacto.current ? billetes.anota() : undefined, metodo === 'efectivo' && !pagoTodo ? recibido : undefined)
    const conEscena = animacionActiva('cobro') && !pagoTodo
    if (metodo === 'tarjeta' && !deUnToque) {
      // Nada se da por cobrado todavía: el monto viaja a la terminal y la escena la sigue paso a paso.
      // Si la terminal está aparte, la escena empieza cuando digan que pasó: antes taparía cuánto hay que pasar.
      if (conEscena && !terminal.aMano) {
        enEscena.current = true
        correr([[0, 'entra']])
      }
      if (reintenta) terminal.reintentar(t)
      else terminal.mandar({ id: idDeTrabajo('cobro'), monto: aPagar }, t)
      return
    }
    if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) return void mandarCobro(t)
    setToma(t)
    // Con la animación de cobro encendida (y sin «calma»): una sola secuencia que acaba en el recibo.
    if (conEscena) {
      enEscena.current = true
      recibida.current = t
      setFoto({ recibido, cambio: cambioDe })
      correr(guionDe(metodo, cambioDe > 0.004, () => setContar(true), () => cobrar(t)))
      return
    }
    cobrar(t)
  }
  // De vuelta con un cobro en la terminal: se retoma donde va, con su escena si todavía contesta.
  useEffect(() => {
    if (!toma) return
    empezarCobro(n)
    if (!terminal.ocupada || !animacionActiva('cobro')) return
    enEscena.current = true
    correr([[0, terminal.fase === 'encurso' ? 'espera' : 'entra']])
    // Sólo al llegar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Lo que la terminal va contestando: la escena avanza con ella y, si no se cobró, todo vuelve a su sitio con el porqué.
  useEffect(() => {
    if (terminal.fase === 'quieta') return void (toma === null && metodo === 'tarjeta' && sesion().cobrando && !entrega.current && sinCuenta())
    const d = dice(terminal)
    const dicho = [d.titulo.replace(/[.…]+$/, ''), d.detalle].filter(Boolean).join('. ')
    setAlerta(terminal.fase === 'fallo' ? dicho : '')
    setAviso(terminal.fase === 'fallo' ? '' : dicho)
    if (terminal.fase === 'encurso') {
      if (enEscena.current) correr([[0, 'espera']])
    } else if (terminal.fase === 'listo') {
      if (enEscena.current) correr(cierre(0, () => cobrar(toma!)))
      else cobrar(toma!)
    } else if (terminal.fase === 'fallo') {
      enEscena.current = false
      // Si un intento no contestó, no se sabe si cobró: lo tomado se queda, para reintentar ese mismo cobro y no otro.
      if (!terminal.duda) soltar()
      reiniciar()
      asomar(null)
      momento('error')
    }
    // Sólo al cambiar de paso: `cobrar` es el de este mismo render (nada se puede tocar mientras va en camino).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminal.fase, terminal.intento])
  // Otra forma de pago después de un cobro que no pasó: ya es otro cobro, y la terminal vuelve a su reposo. Si no se sabe si pasó,
  // primero se pregunta, y mientras nadie diga que no, sigue siendo el mismo.
  const elegirForma = (m: Metodo) => (terminal.duda && m !== metodo ? setPregunta(m) : setMetodo(m))
  const noPaso = () => {
    const otra = pregunta!
    const yaNo = () => {
      setMetodo(otra)
      soltar()
    }
    setPregunta(null)
    const va = terminal.noPaso()
    // Con el motor se suelta cuando quedó escrito quién lo dijo. Si no se pudo, sigue siendo el mismo cobro.
    if (va) void va.then(yaNo)
    else yaNo()
  }
  useEffect(() => {
    if (metodo !== 'tarjeta' && terminal.fase === 'fallo') terminal.cerrar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metodo])

  // Cobrar con una mano (teléfono): mientras el botón de cobrar no se ve, una píldora sobre la barra lo trae. En
  // efectivo cobra lo exacto de un toque; con tarjeta manda el cobro. La pantalla baja sola a la escena.
  const zonaCobro = useRef<HTMLDivElement>(null)
  const [aMano, setAMano] = useState(false)
  useEffect(() => {
    const el = zonaCobro.current
    if (!el) return
    // «A la vista» es que quepa casi entera: el teclado y, justo debajo, el botón.
    const ve = new IntersectionObserver(([e]) => setAMano(e.intersectionRatio < 0.8), { threshold: [0, 0.8, 1] })
    ve.observe(el)
    return () => ve.disconnect()
  }, [])
  // «Faltan $X» al tocarlo: el foco va a las teclas del monto recibido (ahí se resuelve) y no se cobra nada.
  const irAlMonto = () => (zonaCobro.current?.querySelector<HTMLElement>('.ga[data-abierta] .mo-suma') ?? zonaCobro.current?.querySelector<HTMLElement>('.a-teclado .a-tecla'))?.focus()
  const cobrarAMano = () => {
    zonaCobro.current?.closest('.a-cobro-pago')?.scrollIntoView({ block: 'end', behavior: seMueve() ? 'smooth' : 'auto' })
    if (faltaDecidir) return setNadie({ exacto: true })
    if (metodo !== 'efectivo' || pagoTodo || enCaja === 'nose') return alCobrar()
    // Ya estaba escrito: se cobra.
    if (recibido === centavos(aPagar)) return alCobrar()
    // El efectivo exacto: se escribe y se cobra en el siguiente cuadro, ya con lo recibido puesto.
    exacto.current = true
    setEscrito(String(centavos(aPagar)))
  }
  useEffect(() => {
    if (!exacto.current) return
    if (recibido >= aPagar - 0.004) alCobrar()
    exacto.current = false
    // Sólo cuando llega lo escrito por «Cobrar exacto».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [escrito])
  useEffect(() => {
    if (!sigueCon) return
    setSigueCon(null)
    if (!sigueCon.cobra) return void (metodo === 'efectivo' && aPagar > 0 && irAlMonto())
    // Si la cuenta cambió otra vez entretanto, se queda a la vista con su total nuevo: no se cobra algo que el botón no decía.
    if (aPagar !== sigueCon.monto || !alcanza) return
    exacto.current = sigueCon.exacto
    alCobrar()
    exacto.current = false
    // Sólo al decidir: `alCobrar` es el de este mismo render, ya con la cuenta como quedó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sigueCon])

  /** Qué se pregunta al irse con una tarjeta de por medio. `undefined`: lo de siempre. `null`: nada. */
  const alSalir = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? alSalirConTarjeta(terminal, laMesa(n)) : undefined

  return (
    <>
      <div data-sale={fase === 'sale' ? '' : undefined} className="a-cobro-raiz grid grid-cols-1 items-start gap-x-4 gap-y-4 pt-4 lg:grid-cols-12">
        <p className="sr-only" role="status" aria-live="polite">
          {aviso}
        </p>
        <p className="sr-only" role="alert">
          {alerta}
        </p>
        {/* Orden de llegada (ui/construir.ts): el total (0), la forma de pago (1) y lo que se ajusta (2). */}
        <Suelta i={0} className="a-cobro-cab min-w-0 lg:col-span-7 lg:col-start-1 lg:pt-4">
          {llevar && <BolsaMini pedido={llevar} ancho={104} className="b-cobro-bolsa" />}
          <p className="a-etiqueta">{llevar ? 'Cobrar para llevar' : 'Cobrar'}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">{llevar?.nombre || nombreDeMesa(n)}</h1>
            <CambiarMesa talla="chico" disabled={fija}>
              {llevar ? 'Cobrar otra' : 'Cambiar mesa'}
            </CambiarMesa>
            {!llevar && (
              <Boton tono="secundario" talla="chico" antes={Add01Icon} aria-haspopup="dialog" disabled={ocupado || !!toma} onClick={() => setHoja('agregar')}>
                {/* Donde la columna es angosta queda el ícono: así «Cliente» no baja de renglón. */}
                <span className="lg:max-[1179px]:sr-only">Agregar</span>
              </Boton>
            )}
            {/* La bolsa ya trae a nombre de quién. */}
            {!llevar && <Boton tono="secundario" talla="chico" antes={UserIcon} aria-haspopup="dialog" disabled={fija} onClick={() => (exigir('ponerCliente'), setHoja('cliente'))}>
              <span key={cliente?.id ?? 'nadie'} className="a-cambia">
                {cliente ? cliente.nombre : 'Cliente'}
              </span>
            </Boton>}
            {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && cliente && !llevar && <SuFrecuente mesa={mesa.n} cliente={cliente.id} lineas={lineas} disabled={fija} />}
          </div>
          {/* El contexto en una línea de texto; lo que pide atención, como estado en su tono. */}
          <p className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[0.9375rem] text-suave">
            {llevar ? (
              <span>
                Para las <span className="font-medium text-tinta tabular-nums">{horaDe(llevar.para)}</span> · {estaLista(llevar) ? 'lista para entregar' : `${faltanDe(llevar)} en cocina`}
              </span>
            ) : (
            <span>
              <span className="font-medium text-tinta tabular-nums">{mesa.comensales}</span> {mesa.comensales === 1 ? 'persona' : 'personas'} · atiende{' '}
              <span className="font-medium text-tinta">{MESEROS[mesa.mesero].corto}</span>
            </span>
            )}
            {esperaCobro(estadoVisual(mesa)) && (
              <Estado tono="alerta" talla="grande">
                Pidió la cuenta{mesa.cuentaHace ? ` hace ${mesa.cuentaHace}\u00a0min` : ''}
              </Estado>
            )}
          </p>
        </Suelta>

        {/* El total: enorme y directo sobre el gradiente. */}
        <Suelta i={0} className="a-cobro-total min-w-0 pt-3 pb-2 lg:col-span-7 lg:col-start-1 lg:pt-6 lg:pb-5">
          <p className="a-etiqueta">{empezada ? `Falta por cobrar · van ${pagadas} de ${partes} partes` : 'Total a cobrar'}</p>
          {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && empezada && s.cuentas?.[mesa.n] && (
            <Boton tono="secundario" talla="chico" className="mt-2" aria-haspopup="dialog" disabled={ocupado || !!toma} onClick={() => setHoja('pagos')}>
              Lo que ya pagaron
            </Boton>
          )}
          <Cifra key={mesa.n} valor={falta} decimales={2} prefijo="$" lectura={mxn(falta)} ya className="-my-[0.07em] text-[clamp(4rem,9.6vw,8.5rem)]" />
          <p className="text-[0.9375rem] text-suave">
            Consumo <span className="font-medium text-tinta tabular-nums">{mxn(bruto)}</span>
            {montoDescuento > 0 && (
              <>
                <span aria-hidden> · </span>
                <span key={montoDescuento} className="a-cambia">
                  descuento <span className="font-medium text-tinta tabular-nums">−{mxn(montoDescuento)}</span>
                </span>
              </>
            )}
            {ivaAparte > 0 && (
              <>
                <span aria-hidden> · </span>
                IVA <span className="font-medium text-tinta tabular-nums">{mxn(ivaAparte)}</span>
              </>
            )}
            {conPropina && (
              <>
                <span aria-hidden> · </span>
                propina <span className="font-medium text-tinta tabular-nums">{mxn(montoPropina)}</span>
              </>
            )}
            {cobro.anticipo > 0 && (
              <>
                <span aria-hidden> · </span>
                anticipo <span className="font-medium whitespace-nowrap text-tinta tabular-nums">−{mxn(cobro.anticipo)}</span>
              </>
            )}
            {empezada && (
              <>
                <span aria-hidden> · </span>
                ya dieron <span className="font-medium text-tinta tabular-nums">{mxn(entregas.reduce((t, e) => centavos(t + e.monto), 0))}</span>
              </>
            )}
            {cobro.deMas > 0 && (
              <>
                <span aria-hidden> · </span>
                pagaron de más <span className="font-medium text-alerta tabular-nums">{mxn(cobro.deMas)}</span>
              </>
            )}
          </p>
          <div className="flex flex-col items-start">
            <SeAcaboYaCobrado mesa={mesa.n} lineas={lineasDe(s, mesa.n)} />
          </div>
        </Suelta>

        {/* Lo que se ajusta antes de cobrar, en una sola tarjeta de tres renglones (ronda 4: cabe sin desplazar). */}
        <div inert={fija} data-apagado={fija ? '' : undefined} className="a-cobro-lado min-w-0 lg:col-span-7 lg:col-start-1">
          <Tarjeta i={2} className="a-cobro-ajustes grid divide-y divide-raya px-6 sm:px-7">
            {conPropina && (
              <div className="py-5 sm:py-6" inert={empezada}>
                <PropinaCompacta propina={propina} eligio={eligio} consumo={consumo} sugeridas={venta.propina.sugeridas} quien={!mesero || venta.propina.elige === 'todos' ? undefined : venta.propina.elige === 'caja' ? 'la caja' : 'el cliente'} alCambiar={(p) => elegir({ propina: p })} />
              </div>
            )}
            {sePuedeDividir && (
              <div className="py-5" data-abierto={partes > 1 ? '' : undefined}>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <div className="min-w-0">
                    <h2 className="a-etiqueta">Dividir la cuenta</h2>
                    <p key={partes === 1 ? 'una' : porPlatillo ? 'suyo' : 'parejo'} className="a-cambia mt-1 text-[0.9375rem]">
                      {partes === 1 ? (
                        'Una sola cuenta'
                      ) : porPlatillo || cobro.recalculada ? (
                        <span className="tabular-nums">
                          {montos.map((m, i) => (
                            <span key={i}>
                              {i > 0 && <span className="text-suave"> · </span>}
                              <span className="font-medium">{mxn(m)}</span>
                            </span>
                          ))}
                        </span>
                      ) : (
                        <>
                          <span className="font-medium tabular-nums">{mxn(montos[0])}</span> <span className="text-suave">por persona</span>
                        </>
                      )}
                    </p>
                  </div>
                  <Contador etiqueta="Partes de la cuenta" valor={partes} min={empezada ? Math.min(partes, pagadas + 1) : 1} max={Math.max(2, mesa.sillas, empezada ? pagadas + 1 : 0)} alCambiar={(n) => elegir({ partes: n, tocoPartes: true })} />
                </div>
                {/* Con más de una parte se abre cómo: parejo o cada quien lo suyo. */}
                <div className="a-dobla" inert={partes === 1}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 pt-4">
                      <Segmentado
                        etiqueta="Cómo se divide"
                        opciones={DIVIDIR}
                        valor={modo}
                        alCambiar={(m) => {
                          elegir({ modo: m, tocoPartes: true })
                          if (m === 'platillos') setHoja('repartir')
                        }}
                        talla="md"
                      />
                      {porPlatillo && (
                        <Boton tono="secundario" talla="chico" aria-haspopup="dialog" onClick={() => setHoja('repartir')}>
                          Repartir platillos
                        </Boton>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div className="py-5 sm:py-6" inert={empezada}>
              <CuentaResumen
                mesa={mesa.n}
                lineas={lineas}
                previo={previo}
                bruto={bruto}
                descuento={montoDescuento > 0 ? descuento : undefined}
                rebaja={montoDescuento}
                conPropina={conPropina}
                consumo={consumo}
                partido={partido}
                propina={propina}
                montoPropina={montoPropina}
                total={total}
                anticipo={cobro.anticipo}
                sinEnviar={sinEnviar}
                alDescontar={venta.descuentos.activos || descuento ? () => setHoja('descuento') : undefined}
              />
            </div>
          </Tarjeta>
        </div>

        <Tarjeta i={1} hueco="a-cobro-pago lg:sticky lg:top-4 lg:col-span-5 lg:col-start-8 lg:row-span-4 lg:row-start-1" className="a-cobro-pago-caja flex flex-col p-5 sm:p-6 lg:max-h-[calc(100dvh-11rem)]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="mr-auto text-[1.375rem] font-light tracking-[-0.025em]">{pagoTodo ? 'Ya está pagada' : 'Forma de pago'}</h2>
            {partes > 1 && !pagoTodo && (
              <p className="text-[0.9375rem] text-suave">
                {porPlatillo ? 'Persona' : 'Parte'}{' '}
                <span key={sigue} className="a-brinca inline-block font-medium text-tinta tabular-nums">
                  {sigue + 1}
                </span>{' '}
                de {partes}
              </p>
            )}
            {completo.ultima && completo.aPagar > 0 && (
              <div inert={ocupado || !!toma} className="a-cambia -my-1">
                <ConVarias metodo={metodo} falta={completo.aPagar} solo={cobro.queda === undefined ? null : aPagar} alCambiar={setSolo} />
              </div>
            )}
          </div>
          <div inert={ocupado || esperaEse} hidden={pagoTodo} className="mt-4">
            {formaPago === 'lista' ? (
              <Selector etiqueta="Forma de pago" opciones={FORMAS_LISTA.filter((f) => formas.includes(f.value))} valor={metodo} alCambiar={elegirForma} className="w-full" />
            ) : (
              <Segmentado etiqueta="Forma de pago" opciones={FORMAS.filter((f) => formas.includes(f.value))} valor={metodo} alCambiar={elegirForma} talla="md" />
            )}
          </div>
          <div ref={zonaCobro} className="relative mt-5 flex min-h-[16.5rem] flex-1 flex-col">
            <div inert={fase !== 'reposo'} data-oculto={fase !== 'reposo' ? '' : undefined} className="a-cobro-contenido a-desliza -mx-1 min-h-0 flex-1 px-1 pb-1">
              {pagoTodo && (
                <div className="grid gap-1 text-[0.9375rem] text-pretty text-suave" role="status">
                  <p>
                    El anticipo{s.anticipos?.[mesa.n]?.cliente ? ` de ${s.anticipos[mesa.n].cliente}` : ''} cubrió la cuenta. No hay nada más que cobrar.
                  </p>
                  {cobro.sobra > 0 && (
                    <p>
                      Sobran <span className="font-medium text-tinta tabular-nums">{mxn(cobro.sobra)}</span>. No se regresan solos: lo resuelve gerencia.
                    </p>
                  )}
                </div>
              )}
              {metodo === 'efectivo' && !pagoTodo && <Efectivo aPagar={aPagar} escrito={escrito} setEscrito={setEscrito} deja={conPropina && !fija && !(mesero && venta.propina.elige === 'caja') ? { puede: sePuedeDejar, hace: dejarCambio } : undefined} billetes={venta.anotarBilletes ? billetes : undefined} />}
              {metodo === 'tarjeta' && <ConTarjeta vuelta={terminal} deUnToque={deUnToque} conOtra={terminal.conOtra} alNoPaso={terminal.duda && !ocupado && !yaCobro(terminal) ? () => setPregunta('tarjeta') : undefined} alDejar={terminal.fallo === 'porAclarar' ? () => (terminal.dejar(), soltar()) : undefined} />}
              {metodo === 'transferencia' && <ConTransferencia mesa={n} aPagar={aPagar} />}
            </div>
            {metodo === 'efectivo' && <EscenaEfectivo fase={fase} discoRef={discoRef} recibido={foto.recibido} cambio={foto.cambio} contar={contar} />}
            {metodo === 'tarjeta' && <EscenaTarjeta fase={fase} discoRef={discoRef} vuelta={terminal.fase === 'quieta' || terminal.fase === 'fallo' ? undefined : terminal.fase} texto={deUnToque ? DE_UN_TOQUE.anotando : dice(terminal).titulo} />}
            {metodo === 'transferencia' && <EscenaTransferencia fase={fase} discoRef={discoRef} />}
          </div>
          {/* Sin alcanzar no se cobra, pero el botón sigue ahí (`aria-disabled`: con foco) y dice cuánto falta; tocarlo lleva al teclado. Cobrando sí se apaga del todo. */}
          <BotonLiquido
            icono={diSiPaso ? Tick02Icon : reintenta || enCaja === 'nose' ? Refresh01Icon : ArrowRight01Icon}
            disabled={ocupado || esperaTurno}
            aria-disabled={!alcanza && !faltaDecidir && !ocupado ? true : undefined}
            data-sonido={!alcanza || faltaDecidir ? 'ninguno' : undefined}
            onClick={alcanza || faltaDecidir ? alCobrar : irAlMonto}
            className="mt-4 w-full"
          >
            <span key={ocupado ? 'va' : !alcanza ? 'falta' : diSiPaso ? 'paso' : reintenta || enCaja === 'nose' ? 're' : metodo === 'transferencia' ? 'confirma' : 'cobra'} className="a-cambia">
              {ocupado ? 'Cobrando…' : !alcanza ? (
                <>
                  <span className="sr-only">Cobrar: </span>Faltan {mxn(aPagar - recibido)}
                </>
              ) : diSiPaso ? 'Ya pasó' : enCaja === 'nose' ? 'Reintentar cobro' : pagoTodo ? 'Cerrar la cuenta' : reintenta ? otraVez : metodo === 'transferencia' ? 'Confirmar' : 'Cobrar'}
            </span>
            {alcanza && !pagoTodo && (
              <>
                {' '}
                <span className="font-normal tabular-nums opacity-80">· {mxn(aPagar)}</span>
              </>
            )}
          </BotonLiquido>
        </Tarjeta>
      </div>

      {/* En el teléfono «Cobrar» queda abajo del teclado: mientras no se ve, lo trae esta píldora sobre la barra. */}
      <div className="a-carrito a-cobro-mano" data-oculto={!aMano || ocupado ? '' : undefined}>
        <BotonLiquido icono={ArrowRight01Icon} disabled={esperaTurno} tabIndex={aMano && !ocupado ? undefined : -1} onClick={cobrarAMano}>
          <span key={metodo} className="a-cambia">
            {diSiPaso ? 'Ya pasó' : enCaja === 'nose' ? 'Reintentar cobro' : pagoTodo ? 'Cerrar la cuenta' : metodo === 'efectivo' ? 'Cobrar exacto' : metodo === 'transferencia' ? 'Confirmar' : reintenta ? otraVez : 'Cobrar con tarjeta'}
          </span>
          {!pagoTodo && (
            <>
              {' '}
              <span className="font-normal tabular-nums opacity-80">· {mxn(aPagar)}</span>
            </>
          )}
        </BotonLiquido>
      </div>

      <NadieLoMando
        abierta={nadie !== null && faltaDecidir}
        mesa={mesa.n}
        decide={decide}
        alCerrar={() => setNadie(null)}
        alMandar={() => decidio(decide.si, () => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? mandarParaCobrar : mandaAlCobrar)(mesa.n, ids))}
        alQuitar={() => decidio(decide.sin, () => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? quitarParaCobrar : quitaAlCobrar)(mesa.n, ids))}
        alDejar={() => decidio(decide.si, () => setDejados([...dejados, ...ids]))}
      />
      <AntesDeSalir cobro={toma && metodo === 'tarjeta' && terminal.fase !== 'listo' && alSalir !== null ? { mesa: n, monto: aPagar, enCamino: terminal.ocupada, dice: alSalir } : null} />
      <NoSeSabe
        abierta={pregunta !== null && terminal.duda && !ocupado}
        mesa={n}
        monto={aPagar}
        texto={typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? SI_NO_PASO : undefined}
        puede={!rol || puede(rol, 'cobrar')}
        alCerrar={() => setPregunta(null)}
        alNoPaso={noPaso}
        alDejar={() => {
          setPregunta(null)
          soltar()
        }}
      />
      {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && s.cuentas?.[mesa.n] && <HojaPagos abierta={hoja === 'pagos'} alCerrar={() => setHoja(null)} mesa={mesa.n} viva={s.cuentas[mesa.n]} />}
      <HojaDescuento abierta={hoja === 'descuento'} alCerrar={() => setHoja(null)} mesa={mesa.n} />
      <HojaAgregar abierta={hoja === 'agregar'} alCerrar={() => setHoja(null)} mesa={mesa.n} />
      <HojaCliente abierta={hoja === 'cliente'} alCerrar={() => setHoja(null)} mesa={mesa.n} />
      <HojaRepartir abierta={hoja === 'repartir'} alCerrar={() => setHoja(null)} lineas={lineas} previo={previo} personas={partes} reparto={reparto} alRepartir={(r) => elegir({ reparto: r })} paga={porPlatillo ? montos : undefined} />
    </>
  )
}

/** Con el programa apagado no hay nada que enseñar. */
function SuFrecuente(p: Parameters<typeof SuPremio>[0]) {
  return useFrecuentesDelMotor()?.encendido ? <SuPremio {...p} /> : null
}

/** El botón se despliega en la retícula de mesas: se puede cobrar cualquiera con consumo. */
function CambiarMesa({ talla, disabled, className, children }: { talla?: 'chico'; disabled?: boolean; className?: string; children: ReactNode }) {
  const s = useSesion()
  return (
    <ElegirMesa
      talla={talla}
      disabled={disabled}
      className={className}
      titulo="¿Qué se cobra?"
      nota="Una bolsa por pagar o cualquier mesa con consumo."
      bolsas
      mesas={s.mesas}
      valor={s.mesa}
      puede={(m) => enServicio(m.estado) && (consumoDe(s, m.n) > 0 || cobroAbierto(s, m.n) !== undefined || cobroPorSaberse(s, m.n) !== undefined || s.anticipos?.[m.n] !== undefined)}
      alElegir={elegirMesa}
    >
      {children}
    </ElegirMesa>
  )
}
