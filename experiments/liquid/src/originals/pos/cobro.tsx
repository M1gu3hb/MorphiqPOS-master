// POS líquido · el cobro: la forma de pago (GlassButtonGroup), el efectivo con su teclado y el
// cambio, la terminal o la CLABE, y COBRAR: un GlassSlideToConfirm. Mientras se arrastra, la página
// se inclina hacia él (pullPage del kit); al soltarlo al final, la página decide (turn o deny).

import {
  Alert02Icon,
  BankIcon,
  Cash01Icon,
  CreditCardIcon,
  NfcIcon,
  SmartPhone01Icon,
} from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'

import { GlassButtonGroup, GlassButtonGroupItem, GlassSlideToConfirm } from '@/components/liquid-glass'
import { pullPage } from '@/components/liquid-glass/glass-sweep'
import { cx } from '@/site/ui'
import { warmTurn } from '../fx'
import { mxn } from '../mx'
import { BILLETES } from './catalog'
import { METODOS, PROPINAS, folioTexto, propinaDe, type Caja, type Metodo } from './state'
import { Ico, IcoBorrar, Pesos, Raya, Spinner } from './ui'

const ICONOS: Record<Metodo, typeof Cash01Icon> = { efectivo: Cash01Icon, tarjeta: CreditCardIcon, transferencia: BankIcon }

/** Lo que la caja dice mientras espera, según la forma de pago. */
export const ESPERA: Record<Metodo, string> = {
  efectivo: 'Registrando la venta…',
  tarjeta: 'Conectando con el banco…',
  transferencia: 'Esperando la confirmación del banco…',
}

export type Rechazo = { titulo: string; detalle: string }

export function Cobro({
  caja,
  procesando,
  rechazo,
  simulado,
  onCobrar,
  keepRef,
  className,
}: {
  caja: Caja
  procesando: boolean
  /** El último rechazo, hasta el siguiente intento o hasta cambiar la forma de pago. */
  rechazo: Rechazo | null
  /** El rechazo de la demo está activo (y aplica a esta forma de pago). */
  simulado: boolean
  onCobrar: () => Promise<unknown>
  /** La caja que se queda viva durante el giro: el estado y el deslizador. */
  keepRef: Ref<HTMLDivElement>
  className?: string
}) {
  const { metodo, cuentas: c, lineas, efectivo } = caja
  const falta = c.total - efectivo.pesos
  const vacio = lineas.length === 0
  const corto = metodo === 'efectivo' && falta > 0.004
  const bloqueado = vacio || corto
  const caja2 = useRef<HTMLDivElement>(null)
  // El relleno que regresa tras un rechazo es rojo; al tomar el deslizador otra vez vuelve al verde.
  const [fallo, setFallo] = useState(false)

  // Tras un rechazo el deslizador dice «Rechazado · desliza otra vez» (en rojo) hasta el siguiente
  // intento: el del kit sólo lo limpia al deslizar. Si antes cambia lo que se cobra (otra forma de pago,
  // otro monto, la demo ya no rechaza), ese aviso ya no aplica y el deslizador vuelve a empezar (uno nuevo).
  const [intento, setIntento] = useState(0)
  const contexto = `${metodo}|${caja.porCobrar}|${simulado}`
  const fallidoEn = useRef<string | null>(null)
  useEffect(() => {
    if (procesando) fallidoEn.current = null
    else if (fallidoEn.current !== null && fallidoEn.current !== contexto) {
      fallidoEn.current = null
      setFallo(false)
      setIntento((n) => n + 1)
    }
  }, [contexto, procesando])

  // La página se inclina mientras se arrastra el deslizador (y prepara su giro después de 3 s quieta).
  useEffect(() => {
    const slider = caja2.current?.querySelector('[role="slider"]')
    if (slider) return pullPage(slider, 'center')
  }, [intento])

  // Dos cosas del deslizador corren siempre: su spinner (oculto hasta que cobra) y el brillo que
  // cruza la etiqueta. Mientras algo corre en la foto de la página que el kit inclina, la vuelve a
  // tomar cada 120 ms: en cada latido, lectura o «no» de la caja. Con `data-glass-skip` (la salida que
  // el kit documenta) no cuentan; la etiqueta sigue en la foto, sólo sin su brillo, que congelado no
  // diría nada. El vidrio del propio deslizador no usa esa marca: su brillo bajo el pulgar no cambia.
  useEffect(() => {
    caja2.current?.querySelectorAll('[data-glass-slide="spinner"], [data-glass-slide="band"]').forEach((el) => {
      if (!el.hasAttribute('data-glass-skip')) el.setAttribute('data-glass-skip', '')
    })
  })

  const etiqueta = vacio ? 'Agrega productos para cobrar' : corto ? 'Captura el efectivo recibido' : `Desliza para cobrar ${mxn(caja.porCobrar)}`

  return (
    <section aria-label="Cobro" className={cx('flex min-h-0 flex-col bg-surface', className)}>
      <header className="relative flex items-end justify-between gap-3 px-5 py-4">
        <Raya lado="abajo" />
        <div>
          <h2 className="text-body font-semibold text-foreground">Cobro</h2>
          <p className="text-caption text-muted-foreground">Ticket {folioTexto(caja.folio)}</p>
        </div>
        <div className="text-right">
          <p className="text-caption text-muted-foreground">Por cobrar</p>
          <Pesos value={caja.porCobrar} className="text-[22px] leading-tight font-semibold text-foreground" />
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3.5 px-5 pt-4 pb-5">
        {/* Mientras el banco responde, la forma de pago y lo recibido quedan fijos: cambiarlos a medio cobro
            dejaba la espera y el rechazo hablando de otra forma de pago. */}
        <div inert={procesando} className="flex min-h-0 flex-1 flex-col gap-3.5">
          <GlassButtonGroup aria-label="Forma de pago" size="lg" className="flex w-full bg-muted text-foreground">
            {(Object.keys(METODOS) as Metodo[]).map((m) => (
              <GlassButtonGroupItem
                key={m}
                aria-pressed={metodo === m}
                onClick={() => caja.setMetodo(m)}
                className={cx(
                  'min-w-0 flex-1 px-1! transition-colors duration-200',
                  metodo === m ? 'bg-brand text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className="flex flex-col items-center gap-[3px] text-[11.5px] leading-none font-semibold">
                  <Ico icon={ICONOS[m]} size={16} />
                  {METODOS[m]}
                </span>
              </GlassButtonGroupItem>
            ))}
          </GlassButtonGroup>

          {metodo === 'efectivo' && <Efectivo caja={caja} />}
          {metodo === 'tarjeta' && <Tarjeta caja={caja} simulado={simulado} />}
          {metodo === 'transferencia' && <Transferencia folio={caja.folio} simulado={simulado} />}
        </div>

        <div
          ref={(el) => {
            caja2.current = el
            if (typeof keepRef === 'function') keepRef(el)
            else if (keepRef) (keepRef as { current: HTMLDivElement | null }).current = el
          }}
          data-sweep-keep=""
          className="-mx-3 -mb-3 rounded-[34px] px-3 pt-1 pb-3"
          onPointerEnter={(e) => {
            const slider = e.currentTarget.querySelector('[role="slider"]')
            if (slider && !bloqueado) warmTurn(slider)
          }}
          onPointerDownCapture={() => setFallo(false)}
          onKeyDownCapture={() => setFallo(false)}
        >
          {rechazo && !procesando && <AvisoRechazo rechazo={rechazo} />}
          <GlassSlideToConfirm
            key={intento}
            size="lg"
            disabled={bloqueado || procesando}
            onConfirm={onCobrar}
            onConfirmError={() => {
              setFallo(true)
              fallidoEn.current = contexto
            }}
            pendingLabel="Procesando"
            successLabel="Pago aprobado"
            // Corta a propósito: «… desliza para reintentar» no cabía en la columna de 1024–1279 px (el aviso de arriba ya explica).
            errorLabel="Rechazado · desliza otra vez"
            fillClassName={fallo ? 'bg-[#d92d43] text-white' : 'bg-[#0e9f6e] text-white'}
            className="w-full"
          >
            {etiqueta}
          </GlassSlideToConfirm>
          {/* Lo que la caja espera va en el renglón de abajo, a la misma altura: nada se mueve mientras la página se inclina. */}
          <p role="status" className={cx('mt-2.5 flex h-5 items-center justify-center gap-2 text-center', procesando ? 'text-ui font-medium text-foreground' : 'text-caption text-muted-foreground')}>
            {procesando ? (
              <>
                <Spinner className="text-brand" />
                {ESPERA[metodo]}
              </>
            ) : caja.montoPropina > 0 ? (
              `Incluye ${mxn(caja.montoPropina)} de propina · IVA incluido`
            ) : (
              'Se cobra al llegar al final · IVA incluido'
            )}
          </p>
        </div>
      </div>
    </section>
  )
}

/** El «no» del banco, justo arriba del deslizador (llega con fx.deny, cuando la página ya soltó la inclinación). */
function AvisoRechazo({ rechazo }: { rechazo: Rechazo }) {
  return (
    <div role="alert" className="mb-3 flex items-start gap-2.5 rounded-2xl border border-danger/30 bg-danger/[0.08] px-3.5 py-3">
      <Ico icon={Alert02Icon} size={18} className="mt-px text-danger" />
      <div className="min-w-0">
        <p className="text-ui font-semibold text-danger">{rechazo.titulo}</p>
        <p className="text-caption text-foreground/80">{rechazo.detalle}</p>
      </div>
    </div>
  )
}

function Efectivo({ caja }: { caja: Caja }) {
  const { efectivo, cuentas: c } = caja
  const falta = c.total - efectivo.pesos
  const alcanza = falta <= 0.004 && c.total > 0
  const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'borrar']
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-muted px-3.5 py-2.5">
          <p className="text-caption text-muted-foreground">Recibido</p>
          <Pesos value={efectivo.pesos} className="text-[21px] leading-tight font-semibold text-foreground" />
        </div>
        <div className={cx('rounded-2xl px-3.5 py-2.5 transition-colors duration-200', alcanza ? 'bg-ok/12' : 'bg-muted')}>
          <p className="text-caption text-muted-foreground">{alcanza || c.total === 0 ? 'Cambio' : 'Faltan'}</p>
          <Pesos value={c.total === 0 ? 0 : Math.abs(falta)} className={cx('text-[21px] leading-tight font-semibold', alcanza ? 'text-ok' : 'text-foreground')} />
        </div>
      </div>
      <div role="group" aria-label="Billetes" className="grid grid-cols-5 gap-1.5">
        <Tecla etiqueta="Monto exacto" onClick={() => caja.fijar(c.total)} chica disabled={c.total === 0}>
          Exacto
        </Tecla>
        {BILLETES.map((b) => (
          <Tecla key={b} etiqueta={`Recibí un billete de ${mxn(b, true)}`} onClick={() => caja.fijar(b)} chica activo={efectivo.nuevo && efectivo.pesos === b}>
            {mxn(b, true)}
          </Tecla>
        ))}
      </div>
      <div role="group" aria-label="Teclado de efectivo" className="grid max-h-[232px] min-h-[196px] flex-1 grid-cols-3 grid-rows-4 gap-1.5 lg:min-h-[160px]">
        {teclas.map((t) => (
          <Tecla key={t} etiqueta={t === 'borrar' ? 'Borrar un dígito' : t} onClick={() => caja.teclear(t)}>
            {t === 'borrar' ? <IcoBorrar size={22} /> : t}
          </Tecla>
        ))}
      </div>
    </div>
  )
}

function Tecla({
  etiqueta,
  onClick,
  children,
  chica,
  activo,
  disabled,
}: {
  etiqueta: string
  onClick: () => void
  children: ReactNode
  chica?: boolean
  activo?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'press grid cursor-pointer place-items-center rounded-xl font-semibold tabular-nums outline-hidden select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40',
        chica ? 'h-9 text-ui' : 'h-full min-h-9 text-lead',
        activo ? 'bg-foreground text-background' : 'bg-foreground/[0.05] text-foreground hover:bg-foreground/[0.09] active:bg-foreground/[0.12]',
      )}
    >
      {children}
    </button>
  )
}

function Tarjeta({ caja, simulado }: { caja: Caja; simulado: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 rounded-2xl bg-muted p-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-brand">
          <Ico icon={NfcIcon} size={22} />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-ui font-semibold text-foreground">
            <span className="size-2 rounded-full bg-ok" aria-hidden />
            Terminal T2 lista
          </p>
          <p className="text-caption text-muted-foreground">Acerca, inserta o desliza la tarjeta y luego desliza para cobrar.</p>
        </div>
      </div>
      <p className="flex items-start gap-2 px-1 text-caption text-muted-foreground">
        <Ico icon={CreditCardIcon} size={14} className="mt-0.5" />
        <span>Visa · Mastercard · American Express · Vales de despensa</span>
      </p>
      <Propinas caja={caja} />
      {simulado && <Simulado />}
    </div>
  )
}

/** La propina que pide el cliente: se suma al cargo de la tarjeta (no a la venta). */
function Propinas({ caja }: { caja: Caja }) {
  const total = caja.cuentas.total
  return (
    <div role="group" aria-labelledby="pos-propina" className="mt-1 flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <p id="pos-propina" className="text-ui font-semibold text-foreground">
          Propina
        </p>
        <p className="truncate text-caption text-muted-foreground">Se suma al cargo</p>
      </div>
      {/* Un control segmentado discreto (como las categorías): elegir propina no debe pesar más que cobrar. */}
      <div className="grid grid-cols-4 gap-1 rounded-[14px] bg-foreground/[0.05] p-1">
        {PROPINAS.map((p) => {
          const elegida = caja.propina === p
          // Sin productos no hay propina que calcular: una raya en lugar de «$0.00» repetido.
          const monto = total > 0 ? mxn(propinaDe(total, p)) : '—'
          return (
            <button
              key={p}
              type="button"
              aria-pressed={elegida}
              aria-label={p === 0 ? 'Sin propina' : total > 0 ? `${p} %, ${monto}` : `${p} %`}
              disabled={total === 0}
              onClick={() => caja.setPropina(p)}
              className={cx(
                'press flex h-[46px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] leading-none outline-hidden select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40',
                elegida
                  ? 'bg-surface text-foreground shadow-[0_1px_3px_rgb(0_0_0/0.14)] dark:bg-foreground/[0.14] dark:shadow-none'
                  : 'text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground',
              )}
            >
              <span className="text-ui font-semibold tabular-nums">{p === 0 ? 'Sin' : `${p} %`}</span>
              <span className={cx('max-w-full truncate px-0.5 text-[11px] tabular-nums', elegida ? 'text-muted-foreground' : 'opacity-80')}>{p === 0 ? 'propina' : monto}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Transferencia({ folio, simulado }: { folio: number; simulado: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-2xl bg-muted p-3.5 text-ui">
        <dt className="text-muted-foreground">CLABE</dt>
        <dd className="text-right font-mono text-foreground tabular-nums">012 180 0153928474 6</dd>
        <dt className="text-muted-foreground">Banco</dt>
        <dd className="text-right text-foreground">BBVA México</dd>
        <dt className="text-muted-foreground">Referencia</dt>
        <dd className="text-right font-mono text-foreground">VOL{folioTexto(folio)}</dd>
      </dl>
      <p className="flex items-start gap-2 px-1 text-caption text-muted-foreground">
        <Ico icon={SmartPhone01Icon} size={14} className="mt-0.5" />
        Pide al cliente que te muestre el comprobante antes de cobrar.
      </p>
      {simulado && <Simulado />}
    </div>
  )
}

/** Recordatorio de la demo: el próximo cobro con tarjeta o transferencia será rechazado. */
function Simulado() {
  return (
    <p className="flex items-center gap-2 rounded-xl border border-dashed border-danger/40 px-3 py-2 text-caption text-danger">
      <Ico icon={Alert02Icon} size={14} />
      Demo: el banco rechazará este cobro.
    </p>
  )
}

