import { Cancel01Icon, Motorbike01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { followGlass } from '@/components/liquid-glass'
import { createToaster, GlassToast, GlassToastAction, GlassToastDescription, GlassToastTitle, GlassToaster } from '@/components/liquid-glass/glass-toast'
import { deny, fly, scan, turn, warmPulse } from '@/originals/fx'
import { hora, mxn } from '@/originals/mx'
import { Barra, BarraTicket } from '@/originals/pos/barra'
import { Bloqueo } from '@/originals/pos/bloqueo'
import { ESCANEABLES, PEDIDOS, TINTAS, type Categoria, type Producto } from '@/originals/pos/catalog'
import { Catalogo } from '@/originals/pos/catalogo'
import { Cobro, type Rechazo } from '@/originals/pos/cobro'
import { Demo } from '@/originals/pos/demo'
import { Recibo } from '@/originals/pos/recibo'
import { folioTexto, useCaja, type Metodo, type Venta } from '@/originals/pos/state'
import { Ticket } from '@/originals/pos/ticket'
import { ResumenTurno, sumar, turnoInicial } from '@/originals/pos/turno'
import { esperar, girando, Ico, libre, POS_CSS, Raya } from '@/originals/pos/ui'
import { column } from '@/site/chrome'
import type { RouteProps } from '@/site/routes'
import { cx } from '@/site/ui'

// POS líquido: la caja de Café Volcán, completa y usable. Lo frecuente (agregar, cambiar cantidades,
// el teclado del efectivo) reacciona en su lugar y con discreción; la pantalla entera reacciona sólo
// en los momentos de peso: el cobro (la página espera al banco y gira en verde, o dice que no), el
// lector de códigos, el pedido que llega, cancelar la venta y la caja que se bloquea y se abre.
// Con movimiento reducido o sin WebGL2 todo pasa igual, sin movimiento: el resultado siempre se ve.

/** Lo que dice la caja cuando el banco rechaza, según la forma de pago. */
const RECHAZOS: Record<Exclude<Metodo, 'efectivo'>, Rechazo> = {
  tarjeta: { titulo: 'Tarjeta rechazada', detalle: 'El banco respondió «fondos insuficientes». Pide otra tarjeta u otra forma de pago.' },
  transferencia: { titulo: 'Transferencia no confirmada', detalle: 'El banco aún no refleja el depósito. Revisa el comprobante o cobra de otra forma.' },
}

/** Lo que dice el aviso de un pedido en línea, un renglón por dato. */
type AvisoPedido = { resumen: string; recoge: string; pago: string }

/** El cobro tarda lo que tarda el banco en la demo: la página se inclina mientras tanto. */
const BANCO_MS = 1500
const ESCRITORIO = '(min-width: 1024px)'

function useEscritorio() {
  const [es, setEs] = useState(() => typeof window !== 'undefined' && matchMedia(ESCRITORIO).matches)
  useEffect(() => {
    const m = matchMedia(ESCRITORIO)
    const cambio = () => setEs(m.matches)
    m.addEventListener('change', cambio)
    return () => m.removeEventListener('change', cambio)
  }, [])
  return es
}

export default function PosLiquido(_: RouteProps) {
  const caja = useCaja()
  const escritorio = useEscritorio()
  const [categoria, setCategoria] = useState<Categoria>('cafe')
  const [vista, setVista] = useState<'venta' | 'recibo'>('venta')
  const [venta, setVenta] = useState<Venta | null>(null)
  const [bloqueada, setBloqueada] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [rechazo, setRechazo] = useState<Rechazo | null>(null)
  const [simular, setSimular] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [pedidos, setPedidos] = useState(0)
  const [hoja, setHoja] = useState(false)
  const [turno, setTurno] = useState(turnoInicial)
  const [toaster] = useState(() => createToaster({ duration: 8000 }))
  const escaneos = useRef(0)
  const llegados = useRef(0)
  const latidoListo = useRef(false)
  const badgeTicket = useRef<HTMLSpanElement>(null)
  const badgeBarra = useRef<HTMLSpanElement>(null)
  const panelTicket = useRef<HTMLDivElement>(null)
  const barraTicket = useRef<HTMLDivElement>(null)
  const keep = useRef<HTMLDivElement>(null)
  const hojaRef = useRef<HTMLElement>(null)
  const verTicket = useRef<HTMLButtonElement>(null)
  const cerrarHoja = useRef<HTMLButtonElement>(null)
  const bloquearBoton = useRef<HTMLButtonElement>(null)
  const antes = useRef({ bloqueada, vista })
  const metodoActual = useRef(caja.metodo)
  useEffect(() => void (metodoActual.current = caja.metodo), [caja.metodo])
  /** Antes de este momento (ms de `performance.now`) tocar un producto no lo agrega: ver `nuevaVenta`. */
  const agregarDesde = useRef(0)

  // Los avisos se van con la página.
  useEffect(() => () => void toaster.dismiss(), [toaster])
  // Un rechazo habla del intento que falló: cambiar la forma de pago, el ticket o la simulación lo quita.
  useEffect(() => setRechazo(null), [caja.metodo, caja.lineas, simular])
  // El foco no se queda en nada cuando la pantalla cambia entera: al abrir la caja regresa a «Bloquear
  // caja» (de donde salió); al empezar otra venta, a la categoría elegida del catálogo.
  useEffect(() => {
    const previo = antes.current
    antes.current = { bloqueada, vista }
    if (previo.bloqueada && !bloqueada) bloquearBoton.current?.focus({ preventScroll: true })
    else if (previo.vista === 'recibo' && vista === 'venta')
      document.querySelector<HTMLElement>('section[aria-label="Catálogo"] [role="radio"][aria-checked="true"]')?.focus({ preventScroll: true })
  }, [bloqueada, vista])

  const cantidades = useMemo(() => Object.fromEntries(caja.lineas.map((l) => [l.producto.id, l.cantidad])), [caja.lineas])
  const simulado = simular && caja.metodo !== 'efectivo'

  // ── La hoja del ticket en el celular ──
  const abrirHoja = (abrir: boolean) => {
    setHoja(abrir)
    // El vidrio de adentro (el contador, la forma de pago, el deslizador) sigue a la hoja mientras sube.
    if (hojaRef.current) followGlass(hojaRef.current)
    if (!abrir) window.setTimeout(() => verTicket.current?.focus({ preventScroll: true }), 30)
  }
  useEffect(() => {
    if (escritorio) setHoja(false)
  }, [escritorio])
  useEffect(() => {
    if (escritorio || !hoja) return
    const root = document.documentElement
    const antes = root.style.overflow
    root.style.overflow = 'hidden'
    const foco = window.setTimeout(() => cerrarHoja.current?.focus({ preventScroll: true }), 80)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && hojaRef.current?.contains(document.activeElement)) abrirHoja(false)
    }
    window.addEventListener('keydown', tecla)
    return () => {
      root.style.overflow = antes
      window.clearTimeout(foco)
      window.removeEventListener('keydown', tecla)
    }
  }, [hoja, escritorio])

  // ── Agregar: el producto vuela al contador del ticket (o de la barra, en el celular) ──
  const blancoGota = () => {
    const destino = matchMedia(ESCRITORIO).matches ? badgeTicket.current : badgeBarra.current
    return destino?.querySelector('[data-glass-host]') ?? destino
  }
  // La gota aterriza con un latido: su programa y la primera foto de la página se preparan una sola
  // vez, cuando el puntero llega al primer producto (cada foto cuesta: no en cada tarjeta).
  const prepararGota = () => {
    const blanco = latidoListo.current ? null : blancoGota()
    if (!blanco) return
    latidoListo.current = true
    warmPulse(blanco)
  }
  const agregar = (producto: Producto, desde: Element) => {
    // A medio cobro el ticket no cambia (el catálogo también está inerte; esto cubre el teclado en vuelo).
    if (procesando) return
    // El segundo clic de un doble clic en «Nueva venta» cae ya en la caja, sobre una tarjeta: no agrega nada.
    if (performance.now() < agregarDesde.current) return
    setAviso(null)
    const enEscritorio = matchMedia(ESCRITORIO).matches
    const blanco = blancoGota()
    if (!blanco) return caja.agregar(producto)
    void fly(desde, blanco, {
      onLand: () => caja.agregar(producto),
      tone: TINTAS[producto.categoria].gota,
      tint: 0.28,
      // Un latido local: el ticket (o la barra) se queda vivo y nítido; el resto se recoge un poco.
      pulse: { strength: 0.5, span: 340, keep: (enEscritorio ? panelTicket.current : barraTicket.current) ?? undefined },
    })
  }

  // ── Escanear: el lector cruza la pantalla y entra lo empacado ──
  const escanear = () => {
    if (leyendo || procesando) return
    const producto = ESCANEABLES[escaneos.current++ % ESCANEABLES.length]
    flushSync(() => {
      setLeyendo(true)
      setAviso(null)
    })
    const lectura = esperar(420)
    const cruzo = scan('left', { tone: 'marca', work: lectura, change: () => caja.agregar(producto, true) })
    lectura.then(() => esperar(cruzo ? 1100 : 0)).then(() => setLeyendo(false))
  }

  // ── Cobrar: la página espera al banco (se inclina) y gira en verde hacia el recibo; o dice que no ──
  const cobrar = () => {
    const slider = keep.current?.querySelector('[role="slider"]')
    const metodo = caja.metodo
    const c = caja.cuentas
    // Lo que se cobra: el total y, con tarjeta, la propina (que no es venta: el turno suma sólo el total).
    const cobrado = caja.porCobrar
    const recibido = metodo === 'efectivo' ? caja.efectivo.pesos : cobrado
    const cerrada: Venta = {
      folio: caja.folio,
      lineas: caja.lineas,
      porcentaje: caja.porcentaje,
      cuentas: c,
      metodo,
      propina: caja.montoPropina,
      tasaPropina: caja.montoPropina > 0 ? caja.propina : 0,
      recibido,
      cambio: metodo === 'efectivo' ? Math.max(0, Math.round((recibido - c.total) * 100) / 100) : 0,
      autorizacion: String(100000 + Math.floor(Math.random() * 900000)),
      fecha: new Date(),
    }
    const falla = simular && metodo !== 'efectivo'
    flushSync(() => {
      setRechazo(null)
      setProcesando(true)
    })
    const banco = esperar(BANCO_MS).then(() => {
      if (falla) throw new Error('rechazado')
    })
    const aprobar = () => {
      setTurno((t) => sumar(t, cerrada.cuentas.total, metodo, cerrada.fecha, cobrado))
      setVenta(cerrada)
      setVista('recibo')
      setProcesando(false)
      setHoja(false)
    }
    let rechazado = false
    const girar = () => {
      if (slider && !rechazado) turn(slider, { tone: 'exito', work: banco, change: aprobar })
    }
    if (!slider) banco.then(aprobar, () => {})
    // Si aún pasa la ola de otro giro (el lector, el cobro anterior), el kit no empezaría este: el
    // banco ya trabaja y el deslizador dice «Procesando»; el giro verde espera a que la ola se vaya.
    else if (girando()) void libre(BANCO_MS, true).then(girar)
    else girar()
    banco.catch(async () => {
      rechazado = true
      setProcesando(false)
      // El «no» espera a que la página suelte la inclinación del cobro (si no, sólo temblaría el deslizador).
      await libre()
      const blanco = keep.current
      if (blanco && metodo !== 'efectivo')
        deny(blanco, {
          change: () => {
            // (Si en esa espera ya cambiaste la forma de pago, el aviso no habla de ella: no se pone.)
            if (metodoActual.current !== metodo) return
            setRechazo(RECHAZOS[metodo])
            // En la hoja del celular el aviso empuja el deslizador: que se vean los dos.
            requestAnimationFrame(() => blanco.scrollIntoView({ block: 'nearest' }))
          },
        })
    })
    return banco
  }

  // ── Nueva venta: de regreso a la caja al instante ──
  // Pasa después de cada cobro: es lo de todos los días, no un momento de peso, y la pantalla entera no
  // reacciona. La caja llega en su lugar (los productos entran con un fundido, el ticket vacío aparece)
  // y, ya a la vista, las cifras del turno ruedan con la venta que se acaba de sumar.
  const nuevaVenta = () => {
    agregarDesde.current = performance.now() + 450
    caja.reiniciar()
    setVenta(null)
    setVista('venta')
    setCategoria('cafe')
    setAviso(null)
  }

  // ── Cancelar la venta (se mantuvo presionado) ──
  const cancelar = () => {
    const folio = caja.folio
    caja.reiniciar()
    setAviso(`El ticket ${folioTexto(folio)} se canceló a las ${hora()}. Puedes empezar otra venta.`)
  }

  // ── Bloquear y abrir la caja ──
  const bloquear = (boton: Element) => {
    setHoja(false)
    turn(boton, { tone: 'noche', tune: { gather: 480 }, change: () => setBloqueada(true) })
  }
  const abrir = async (puntos: Element) => {
    const verificacion = esperar(520)
    // Si el PIN llega cuando aún pasa la cola del giro que cerró la caja (unos 4 s desde que empezó), el
    // giro de abrir la espera —con «Verificando…» a la vista— en lugar de perderse; si no se va, abre sin giro.
    await libre(3500)
    turn(puntos, { tone: 'marca', work: verificacion, tune: { gather: 640 }, change: () => setBloqueada(false) })
    return verificacion
  }

  // ── Un pedido en línea llega: el aviso entra por la esquina y la página se inclina hacia él ──
  const pedido = () => {
    const p = PEDIDOS[llegados.current++ % PEDIDOS.length]
    const recoge = hora(new Date(Date.now() + p.recoge * 60_000))
    const aviso: AvisoPedido = { resumen: p.resumen, recoge: `${p.cliente} recoge a las ${recoge}`, pago: `Pagado en línea · ${mxn(p.total)}` }
    toaster({
      title: `Pedido en línea ${p.folio}`,
      description: `${aviso.resumen}. ${aviso.recoge}. ${aviso.pago}.`,
      data: aviso,
      action: { label: 'Aceptar', onAction: () => setPedidos((n) => n + 1) },
    })
  }

  return (
    // El lienzo del deslizador de cobro (kit) sobresale del riel: se corta en el borde de la ventana, no antes.
    <div className="overflow-x-clip">
      <div className={cx(column, 'flex h-[calc(100dvh-4rem)] min-h-[560px] flex-col lg:min-h-[640px]')}>
        <style>{POS_CSS}</style>
        <h1 className="sr-only">POS líquido · Café Volcán</h1>

        {bloqueada ? (
          <Bloqueo onAbrir={abrir} />
        ) : vista === 'recibo' && venta ? (
          <>
            <Barra leyendo={false} pedidos={pedidos} onEscanear={escanear} onBloquear={bloquear} escanear={false} bloquearRef={bloquearBoton} />
            <Recibo venta={venta} onNueva={nuevaVenta} />
          </>
        ) : (
          <>
            <Barra leyendo={leyendo} pedidos={pedidos} onEscanear={escanear} onBloquear={bloquear} bloquearRef={bloquearBoton} ocupada={procesando} />
            {/* Las rayas entre columnas son el fondo de la rejilla asomando por un hueco de 1 px: color plano, como lo pinta la foto que se inclina. */}
            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px_320px] lg:gap-px lg:bg-border xl:grid-cols-[minmax(0,1fr)_340px_348px]">
              <div className="@container flex min-h-0 min-w-0 flex-col bg-background">
                <Catalogo
                  categoria={categoria}
                  onCategoria={setCategoria}
                  cantidades={cantidades}
                  onAgregar={agregar}
                  onPreparar={prepararGota}
                  bloqueado={procesando}
                />
                <ResumenTurno turno={turno} onVisto={() => setTurno((t) => (t.previo ? { ...t, previo: null } : t))} className="hidden lg:block" />
                <Demo rechazo={simular} onRechazo={setSimular} onPedido={pedido} />
                <BarraTicket
                  articulos={caja.cuentas.articulos}
                  total={caja.cuentas.total}
                  badgeRef={badgeBarra}
                  barraRef={barraTicket}
                  abierta={hoja}
                  onAbrir={() => abrirHoja(true)}
                  botonRef={verTicket}
                />
              </div>

              {/* En el celular, el ticket y el cobro son una hoja que sube; en escritorio, columnas. */}
              <div
                aria-hidden
                onClick={() => abrirHoja(false)}
                className={cx('fixed inset-0 z-40 bg-black/45 transition-opacity duration-300 lg:hidden', hoja ? 'opacity-100' : 'pointer-events-none opacity-0')}
              />
              <aside
                id="pos-hoja"
                ref={hojaRef}
                inert={!escritorio && !hoja}
                aria-label="Ticket y cobro"
                className={cx(
                  'fixed inset-x-0 bottom-0 z-50 block max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface shadow-[0_-24px_60px_-12px_rgb(0_0_0/0.35)] transition-transform duration-500 ease-drawer',
                  hoja ? 'translate-y-0' : 'translate-y-[calc(100%+48px)]',
                  'lg:contents',
                )}
              >
                <div className="relative flex justify-end px-3 pt-3 lg:hidden">
                  <span aria-hidden className="absolute top-2 left-[calc(50%-20px)] h-1 w-10 rounded-full bg-border-strong" />
                  <button
                    ref={cerrarHoja}
                    type="button"
                    onClick={() => abrirHoja(false)}
                    aria-label="Cerrar el ticket"
                    className="press grid size-9 cursor-pointer place-items-center rounded-full bg-muted text-foreground outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
                  >
                    <Ico icon={Cancel01Icon} size={16} />
                  </button>
                </div>
                <Ticket
                  caja={caja}
                  panelRef={panelTicket}
                  badgeRef={badgeTicket}
                  aviso={aviso}
                  onCancelar={cancelar}
                  bloqueado={procesando}
                  className="lg:min-h-0"
                />
                <Raya className="lg:hidden" />
                <Cobro
                  caja={caja}
                  procesando={procesando}
                  rechazo={rechazo}
                  simulado={simulado}
                  onCobrar={cobrar}
                  keepRef={keep}
                  className="lg:min-h-0"
                />
              </aside>
            </div>
          </>
        )}

        {/* Los avisos llegan bajo el encabezado del sitio (no tapan su navegación), alineados al borde de la
            caja; en escritorio, también bajo la barra de la caja: no tapan Escanear ni Bloquear caja. */}
        <GlassToaster
          toaster={toaster}
          title="Pedidos en línea"
          aria-label="Avisos de la caja"
          labels={{ less: 'Mostrar menos', clear: 'Borrar' }}
          className="top-[calc(env(safe-area-inset-top,0px)+4.75rem)]! sm:end-[calc(max(1.5rem,(100vw-1320px)/2)+0.75rem)]! lg:top-[calc(env(safe-area-inset-top,0px)+8.5rem)]!"
        >
          {(t) => {
            const d = t.data as AvisoPedido | undefined
            return (
              <GlassToast
                // (F6 lleva el foco al aviso: `outline-solid` para que su contorno se pinte; ver FOCO_VIDRIO.)
                className="focus-visible:outline-solid"
                icon={
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-[#cf4a26] text-white">
                    <Ico icon={Motorbike01Icon} size={18} />
                  </span>
                }
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <GlassToastTitle />
                  {/* Un renglón por dato: qué preparar, quién y a qué hora recoge, y que ya está pagado. */}
                  <GlassToastDescription className="text-[13px]">
                    {d ? (
                      <>
                        <span className="block truncate">{d.resumen}</span>
                        <span className="sr-only">. </span>
                        <span className="block truncate">{d.recoge}</span>
                        <span className="sr-only">. </span>
                        <span className="block truncate">{d.pago}</span>
                      </>
                    ) : undefined}
                  </GlassToastDescription>
                </div>
                <GlassToastAction className="focus-visible:outline-solid" />
              </GlassToast>
            )
          }}
        </GlassToaster>
      </div>
    </div>
  )
}
