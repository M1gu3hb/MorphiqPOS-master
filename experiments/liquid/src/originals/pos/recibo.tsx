// POS líquido · el recibo: llega con el giro verde del cobro aprobado. A la izquierda lo que
// importa en mostrador (cuánto, cómo y el cambio); a la derecha el ticket impreso. «Nueva venta»
// regresa a la caja al instante (pasa en cada venta: sin giro de pantalla).

import { Add01Icon, CheckmarkCircle02Icon, Mail01Icon, PrinterIcon, Tick02Icon, WhatsappIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { cx } from '@/site/ui'
import { hora, mxn } from '../mx'
import { MARCA } from './catalog'
import { METODOS, folioTexto, type Venta } from './state'
import { FOCO_VIDRIO, Ico } from './ui'

const fecha = new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function Recibo({ venta, onNueva }: { venta: Venta; onNueva: () => void }) {
  const { cuentas: c, metodo } = venta
  const efectivo = metodo === 'efectivo'
  const cobrado = cobradoDe(venta)
  // El foco llega al recibo (quien usa teclado o lector de pantalla sabe que la venta terminó).
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus({ preventScroll: true }), [])

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-[1040px] items-start gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12 lg:py-12">
        <section aria-labelledby="pos-recibo-titulo" className="flex flex-col gap-6 lg:pt-4">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-full bg-ok/15 text-ok">
              <Ico icon={CheckmarkCircle02Icon} size={26} />
            </span>
            <div>
              <h2 id="pos-recibo-titulo" ref={titulo} tabIndex={-1} className="text-title font-semibold text-foreground outline-none">
                Pago aprobado
              </h2>
              <p className="text-body-sm text-muted-foreground">
                Ticket {folioTexto(venta.folio)} · {hora(venta.fecha)} · {METODOS[metodo]}
              </p>
            </div>
          </div>

          <div>
            <p className="text-body-sm text-muted-foreground">Total cobrado</p>
            {/* Cifras grandes sueltas sin tabular-nums: la foto de la página que usan los giros dibuja
                cifras proporcionales, y así coincide con lo que se ve. */}
            <p className="text-[clamp(44px,6vw,64px)] leading-none font-semibold tracking-tight text-foreground">{mxn(cobrado)}</p>
            {venta.propina > 0 && (
              <p className="mt-2 text-body-sm text-muted-foreground">
                Incluye {mxn(venta.propina)} de propina ({venta.tasaPropina} %)
              </p>
            )}
          </div>

          {efectivo ? (
            <div className="flex flex-wrap items-end justify-between gap-4 rounded-3xl bg-ok/12 px-5 py-4 sm:max-w-[440px]">
              <div>
                <p className="text-body-sm font-medium text-ok">Entrega de cambio</p>
                <p className="text-[34px] leading-tight font-semibold text-foreground">{mxn(venta.cambio)}</p>
              </div>
              <p className="text-body-sm text-muted-foreground">Recibiste {mxn(venta.recibido)}</p>
            </div>
          ) : (
            // (La tercera columna mide lo de «Artículos»: así «Transferencia SPEI» cabe en un renglón.)
            <dl className="grid grid-cols-2 gap-3 rounded-3xl bg-muted px-5 py-4 text-body-sm sm:max-w-[440px] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
              <div>
                <dt className="text-muted-foreground">Forma de pago</dt>
                <dd className="font-semibold text-foreground">{metodo === 'tarjeta' ? 'Visa •••• 4821' : 'Transferencia SPEI'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{metodo === 'tarjeta' ? 'Autorización' : 'Clave de rastreo'}</dt>
                <dd className="font-mono font-semibold text-foreground">{metodo === 'tarjeta' ? venta.autorizacion : `MBAN01${venta.autorizacion}`}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Artículos</dt>
                <dd className="font-semibold text-foreground tabular-nums">{c.articulos}</dd>
              </div>
            </dl>
          )}

          <div className="flex flex-col gap-3 sm:max-w-[440px]">
            <GlassButton
              size="lg"
              material="tinted"
              className={cx('w-full bg-brand text-white', FOCO_VIDRIO)}
              icon={<Ico icon={Add01Icon} size={18} />}
              iconPosition="start"
              onClick={() => onNueva()}
            >
              Nueva venta
            </GlassButton>
            <div role="group" aria-label="Ticket para el cliente" className="grid grid-cols-3 gap-2">
              <Accion icono={PrinterIcon} hecho="Impreso">
                Imprimir
              </Accion>
              <Accion icono={WhatsappIcon} hecho="Enviado">
                WhatsApp
              </Accion>
              <Accion icono={Mail01Icon} hecho="Enviado">
                Correo
              </Accion>
            </div>
          </div>
        </section>

        <Papel venta={venta} />
      </div>
    </div>
  )
}

/** Lo que se le cobró al cliente: el total de la venta más la propina. */
const cobradoDe = (venta: Venta) => Math.round((venta.cuentas.total + venta.propina) * 100) / 100

/** Imprimir o enviar: en la demo, el botón confirma en su lugar. */
function Accion({ icono, hecho, children }: { icono: typeof PrinterIcon; hecho: string; children: string }) {
  const [listo, setListo] = useState(false)
  const id = useRef(0)
  useEffect(() => () => window.clearTimeout(id.current), [])
  return (
    <button
      type="button"
      onClick={() => {
        setListo(true)
        window.clearTimeout(id.current)
        id.current = window.setTimeout(() => setListo(false), 2400)
      }}
      className={cx(
        'press inline-flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-2 text-ui font-semibold outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
        listo ? 'border-ok/40 bg-ok/10 text-ok' : 'border-border-strong bg-surface text-foreground hover:bg-muted',
      )}
    >
      <Ico icon={listo ? Tick02Icon : icono} size={16} />
      <span aria-live="polite">{listo ? hecho : children}</span>
    </button>
  )
}

/** El ticket impreso: papel claro en los dos temas, letra de máquina. */
function Papel({ venta }: { venta: Venta }) {
  const { cuentas: c } = venta
  return (
    <figure aria-label={`Ticket impreso ${folioTexto(venta.folio)}`} className="mx-auto w-full max-w-[380px] rounded-[18px] bg-[#fbfaf7] px-6 py-6 font-mono text-[12.5px] leading-relaxed text-[#1b1b1f] border border-[#1b1b1f]/12 dark:border-transparent">
      <div className="text-center">
        <p className="text-[15px] font-bold tracking-[0.18em]">CAFÉ VOLCÁN</p>
        <p>Café Volcán, S.A. de C.V.</p>
        <p>RFC {MARCA.rfc}</p>
        <p className="text-balance">{MARCA.direccion}</p>
      </div>
      <Corte />
      <div className="flex justify-between">
        <span>Ticket {folioTexto(venta.folio)}</span>
        <span>
          {fecha.format(venta.fecha)} {hora(venta.fecha)}
        </span>
      </div>
      <p>
        {MARCA.caja} · Atendió {MARCA.cajero.split(' ')[0]} H.
      </p>
      <Corte />
      <ul>
        {venta.lineas.map((l) => (
          <li key={l.producto.id} className="flex justify-between gap-3">
            <span className="min-w-0">
              {l.cantidad} {l.producto.nombre}
            </span>
            <span className="shrink-0 tabular-nums">{mxn(l.producto.precio * l.cantidad)}</span>
          </li>
        ))}
      </ul>
      <Corte />
      <Renglon etiqueta="Subtotal" valor={mxn(c.subtotal)} />
      {venta.porcentaje > 0 && <Renglon etiqueta={`Descuento ${venta.porcentaje} %`} valor={`−${mxn(c.descuento)}`} />}
      <Renglon etiqueta="IVA 16 %" valor={mxn(c.iva)} />
      <div className="mt-1 flex justify-between text-[15px] font-bold">
        <span>TOTAL</span>
        <span className="tabular-nums">{mxn(c.total)}</span>
      </div>
      <Corte />
      {venta.metodo === 'efectivo' ? (
        <>
          <Renglon etiqueta="Efectivo" valor={mxn(venta.recibido)} />
          <Renglon etiqueta="Cambio" valor={mxn(venta.cambio)} />
        </>
      ) : venta.metodo === 'tarjeta' ? (
        <>
          {venta.propina > 0 && <Renglon etiqueta={`Propina ${venta.tasaPropina} %`} valor={mxn(venta.propina)} />}
          <Renglon etiqueta="Visa •••• 4821" valor={mxn(cobradoDe(venta))} />
          <Renglon etiqueta="Autorización" valor={venta.autorizacion} />
        </>
      ) : (
        <>
          <Renglon etiqueta="Transferencia SPEI" valor={mxn(c.total)} />
          <Renglon etiqueta="Referencia" valor={`VOL${folioTexto(venta.folio)}`} />
        </>
      )}
      <Corte />
      <div className="text-center">
        <p className="font-bold">¡Gracias por tu visita!</p>
        <p className="text-balance">Factura en volcan.mx/factura con el folio VOL{folioTexto(venta.folio)} durante este mes.</p>
      </div>
    </figure>
  )
}

function Renglon({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span>{etiqueta}</span>
      <span className="tabular-nums">{valor}</span>
    </div>
  )
}

function Corte() {
  return <hr aria-hidden className="my-3 border-0 border-t border-dashed border-[#1b1b1f]/25" />
}
