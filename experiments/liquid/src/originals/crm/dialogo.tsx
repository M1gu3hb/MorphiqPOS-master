// CRM con pulso · el trato abierto: un GlassDialog con lo que hace falta para trabajarlo. El
// contacto (con su teléfono y su correo), el monto con el IVA desglosado, la siguiente acción en un
// GlassDateReel con su recordatorio (y dicha en palabras), el historial, «Mover a…» (un menú plano),
// «Enviar propuesta» (GlassActionButton: la página espera mientras sale el correo y gira al terminar)
// y «Marcar como perdido», que pide el motivo y se confirma manteniendo presionado.
// Dentro del panel el color del texto es el del vidrio (`currentColor`): claro sobre vidrio oscuro,
// oscuro sobre vidrio claro.

import {
  Award01Icon,
  Calendar03Icon,
  Call02Icon,
  Cancel01Icon,
  Delete02Icon,
  FileAttachmentIcon,
  Location01Icon,
  Mail01Icon,
  MailSend02Icon,
  MoveIcon,
  Note01Icon,
  ThumbsDownIcon,
  Tick02Icon,
  UserAdd01Icon,
  UserGroupIcon,
  ArrowRight02Icon,
} from '@hugeicons/core-free-icons'
import { createDateInputController } from '@ui-sdk/react/date-input'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { useId, useState, type ReactNode } from 'react'

import { GlassActionButton } from '@/components/liquid-glass'
import Switch from '@/components/liquid-glass/controls/Switch'
import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { cx } from '@/site/ui'
import { TONE_COLORS, useHold, warmTurn } from '../fx'
import { conIva, IVA } from '../mx'
import { ACCIONES, cuandoEvento, diasEnEtapa, diasEntre, enDias, ETAPA, ETAPAS, fechaCorta, fechaDe, hora, isoLocal, MOTIVOS, retorno, VENDEDORES, type Accion, type Etapa, type TipoEvento, type Trato } from './data'
import { Avatar, Ico, Interruptor, Punto, esperar } from './ui'

const centavos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Cuánto tarda en salir el correo con la propuesta (la página se inclina mientras tanto). */
const ENVIO_MS = 1300

export type DialogoProps = {
  trato: Trato | null
  abierto: boolean
  ahora: number
  conVidrio: boolean
  onCerrar: () => void
  /** «Mover a…»: la ruta cierra el diálogo y mueve la tarjeta con su efecto. */
  onMover: (id: string, etapa: Etapa, desde: HTMLElement | null) => void
  /** La propuesta salió (corre dentro del giro del botón). */
  onEnviar: (id: string) => void
  /** Se confirmó que se perdió (se mantuvo presionado): la ruta gira en rojo y lo quita. */
  onPerder: (id: string, motivo: string, boton: HTMLElement) => void
  onProgramar: (id: string, cuando: string) => void
  onAccion: (id: string, accion: Accion, cuando: string) => void
  onRecordatorio: (id: string, encendido: boolean) => void
}

export function DialogoTrato(props: DialogoProps) {
  const { trato, abierto, onCerrar } = props
  return (
    <GlassDialog open={abierto} onOpenChange={(o) => !o && onCerrar()}>
      <GlassDialogContent className="w-[min(46rem,calc(100%-1.5rem))]! gap-3.5! pb-4!">{trato && <Contenido key={trato.id} t={trato} {...props} />}</GlassDialogContent>
    </GlassDialog>
  )
}

function Contenido({ t, ahora, conVidrio, onMover, onEnviar, onPerder, onProgramar, onAccion, onRecordatorio }: DialogoProps & { t: Trato }) {
  const [perdiendo, setPerdiendo] = useState(false)
  const etapa = ETAPA[t.etapa]
  const dias = diasEnEtapa(t, ahora)
  const precio = conIva(t.monto)
  const ganado = t.etapa === 'ganado' && t.ganado !== null
  return (
    <>
      {/* En el teléfono se desplaza todo, encabezado incluido, para dejarle sitio al cuerpo; en pantallas
          más grandes el encabezado se queda y sólo se desplaza el cuerpo. El panel nunca es la caja que se desplaza. */}
      <div className="-mx-[22px] flex min-h-0 flex-col gap-3.5 overflow-y-auto overscroll-contain px-[22px] sm:mx-0 sm:overflow-visible sm:px-0">
        {/* Encabezado: etapa, empresa, monto con IVA. */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 pr-1 text-[13px]">
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-current/10 px-2.5 font-semibold">
              <Punto color={etapa.color} />
              {etapa.nombre}
            </span>
            <span className="opacity-60">{ganado ? `Ganado el ${fechaCorta(t.ganado!)}` : dias === 0 ? 'Entró hoy a la etapa' : `${dias === 1 ? '1 día' : `${dias} días`} en la etapa`}</span>
            <GlassDialogClose aria-label="Cerrar" className="ml-auto h-9! w-9! shrink-0 px-0!">
              <Ico icon={Cancel01Icon} size={16} />
            </GlassDialogClose>
          </div>
          <div className="flex flex-col gap-1">
            <GlassDialogTitle className="text-[22px]! leading-7! tracking-tight">{t.empresa}</GlassDialogTitle>
            <GlassDialogDescription className="mt-0! text-[14px]!">
              {t.giro} · {t.ciudad} · Sistema de {t.kwp} kWp
            </GlassDialogDescription>
          </div>
          <dl className="grid gap-px overflow-hidden rounded-2xl bg-current/10 text-[13px] sm:grid-cols-3">
            {[
              ['Subtotal', centavos.format(precio.subtotal)],
              [`IVA ${Math.round(IVA * 100)}%`, centavos.format(precio.iva)],
              ['Total', centavos.format(precio.total)],
            ].map(([k, v], i) => (
              <div key={k} className="flex items-baseline justify-between gap-3 bg-[color-mix(in_srgb,currentColor_4%,transparent)] px-3 py-2 sm:flex-col sm:items-start sm:justify-start sm:gap-0.5 sm:py-2.5">
                <dt className="opacity-60">{k}</dt>
                <dd className={cx('tabular-nums', i === 2 ? 'font-semibold' : 'font-medium')}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* El cuerpo. En dos columnas, la siguiente acción (lo que se trabaja) va sola a la derecha y el
            contacto y el historial a la izquierda: así cabe sin desplazarse en una pantalla de laptop.
            En el teléfono va en el orden en que se lee: contacto, siguiente acción, historial. */}
        <div className="sm:-mx-[22px] sm:min-h-0 sm:overflow-y-auto sm:overscroll-contain sm:px-[22px]">
          <div className="grid gap-5 pb-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-6">
            <Seccion titulo="Contacto" className="md:col-start-1 md:row-start-1">
              <div className="flex items-center gap-3">
                <Avatar nombre={t.contacto.nombre} size={36} className="bg-current/10! text-current!" />
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{t.contacto.nombre}</p>
                  <p className="truncate text-[13px] opacity-60">{t.contacto.puesto}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <a href={`tel:+52${t.contacto.telefono.replace(/\s/g, '')}`} className={PILDORA}>
                  <Ico icon={Call02Icon} size={14} />
                  {t.contacto.telefono}
                </a>
                <a href={`mailto:${t.contacto.correo}`} className={cx(PILDORA, 'min-w-0')}>
                  <Ico icon={Mail01Icon} size={14} />
                  <span className="truncate">{t.contacto.correo}</span>
                </a>
              </div>
              <p className="flex items-center gap-2 text-[13px]">
                <span className="opacity-60">Responsable</span>
                <Avatar vendedor={t.vendedor} size={20} />
                <span className="font-medium">{VENDEDORES[t.vendedor].nombre}</span>
              </p>
            </Seccion>

            {ganado ? (
              <Seccion titulo="Contrato" className="md:col-start-1 md:row-start-2">
                <p className="flex items-start gap-2 text-[14px] leading-5">
                  <Ico icon={Award01Icon} size={16} className="mt-0.5 text-[#c99a2e]" />
                  Firmado el {fechaCorta(t.ganado!)}. Retorno estimado en {retorno(t)} años; instalación programada para enero.
                </p>
              </Seccion>
            ) : (
              <SiguienteAccion
                t={t}
                ahora={ahora}
                conVidrio={conVidrio}
                onProgramar={onProgramar}
                onAccion={onAccion}
                onRecordatorio={onRecordatorio}
                className="md:col-start-2 md:row-span-2 md:row-start-1"
              />
            )}

            <Seccion titulo="Historial" className={ganado ? 'md:col-start-2 md:row-span-2 md:row-start-1' : 'md:col-start-1 md:row-start-2'}>
              <ol className="flex flex-col">
                {[...t.historial].reverse().map((e, i, todos) => (
                  <li key={e.id} className="relative flex gap-3 pb-3.5 last:pb-0">
                    {i < todos.length - 1 && <span aria-hidden className="absolute top-7 bottom-0 left-[13px] w-px bg-current/15" />}
                    <span className={cx('grid size-7 shrink-0 place-items-center rounded-full', e.tipo === 'ganado' ? 'bg-[#c99a2e] text-white' : e.tipo === 'perdido' ? 'bg-[#e0364b] text-white' : 'bg-current/10')}>
                      <Ico icon={ICONOS[e.tipo]} size={14} />
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p className="text-[13.5px] leading-[18px] text-pretty">{e.texto}</p>
                      <p className="mt-0.5 text-[12px] opacity-55">
                        {cuandoEvento(e.cuando, ahora)}
                        {e.quien ? ` · ${VENDEDORES[e.quien].nombre}` : ' · Automático'}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Seccion>
          </div>
        </div>
      </div>

      {/* El pie: mover, perder, enviar. Al perder, el pie pide el motivo y se confirma manteniendo. */}
      {perdiendo ? (
        <Perder t={t} onCancelar={() => setPerdiendo(false)} onPerder={onPerder} />
      ) : (
        <div className="-mx-2 flex flex-wrap items-center gap-2 pt-1">
          <MoverA t={t} onMover={onMover} />
          {!ganado && (
            <button
              type="button"
              onClick={() => setPerdiendo(true)}
              aria-label="Marcar como perdido"
              className="press inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-current/8 px-4 text-[14px] font-semibold text-[#d92d42] outline-none hover:bg-current/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF] group-data-[glass-tone=dark]/glass:text-[#ff6b78]"
            >
              <Ico icon={ThumbsDownIcon} size={16} />
              <span className="hidden sm:inline">Marcar como perdido</span>
              <span className="sm:hidden">Perdido</span>
            </button>
          )}
          {!ganado && (
            <GlassActionButton
              size="md"
              material="tinted"
              className="ml-auto bg-[#0088ff] text-white group-data-[glass-tone=dark]/glass:bg-[#0091ff]"
              icon={<Ico icon={MailSend02Icon} size={16} />}
              pendingLabel="Enviando"
              successLabel="Enviada"
              resetKey={t.id}
              onAction={() => esperar(ENVIO_MS)}
              sweep={{ from: 'center', colors: TONE_COLORS.marca, change: () => onEnviar(t.id) }}
            >
              {t.propuesta ? 'Reenviar propuesta' : 'Enviar propuesta'}
            </GlassActionButton>
          )}
        </div>
      )}
    </>
  )
}

const PILDORA =
  'press inline-flex h-8 items-center gap-1.5 rounded-full bg-current/8 px-3 text-[13px] font-medium tabular-nums outline-none hover:bg-current/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]'

const ICONOS: Record<TipoEvento, Parameters<typeof Ico>[0]['icon']> = {
  alta: UserAdd01Icon,
  llamada: Call02Icon,
  correo: Mail01Icon,
  reunion: UserGroupIcon,
  visita: Location01Icon,
  propuesta: FileAttachmentIcon,
  etapa: ArrowRight02Icon,
  ganado: Award01Icon,
  perdido: ThumbsDownIcon,
  nota: Note01Icon,
  agenda: Calendar03Icon,
}

function Seccion({ titulo, className, children }: { titulo: string; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cx('flex min-w-0 flex-col gap-2.5', className)}>
      <h3 id={id} className="text-[11px] font-semibold tracking-[0.08em] uppercase opacity-55">
        {titulo}
      </h3>
      {children}
    </section>
  )
}

const diaYMes = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })

/** «hoy», «mañana», «ayer» o «el lunes 14 de diciembre». */
function diaDicho(ms: number, ahora: number) {
  const n = diasEntre(ahora, ms)
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  return `el ${diaYMes.format(ms).replace(',', '')}`
}

/** La siguiente acción dicha como se dice: «Llamada mañana a las 09:00», «Correo vencido: ayer a las 13:00». */
function enPalabras(siguiente: NonNullable<Trato['siguiente']>, ahora: number) {
  const ms = fechaDe(siguiente.cuando).getTime()
  const cuando = `${diaDicho(ms, ahora)} ${new Date(ms).getHours() === 1 ? 'a la' : 'a las'} ${hora(ms)}`
  const nombre = ACCIONES[siguiente.accion]
  if (ms >= ahora) return { vencida: false, texto: `${nombre} ${cuando}` }
  return { vencida: true, texto: `${nombre} ${siguiente.accion === 'correo' ? 'vencido' : 'vencida'}: ${cuando}. Elige otra fecha.` }
}

/** La siguiente acción: qué, cuándo (en ruedas) y si te avisa. */
function SiguienteAccion({
  t,
  ahora,
  conVidrio,
  onProgramar,
  onAccion,
  onRecordatorio,
  className,
}: {
  t: Trato
  ahora: number
  conVidrio: boolean
  onProgramar: DialogoProps['onProgramar']
  onAccion: DialogoProps['onAccion']
  onRecordatorio: DialogoProps['onRecordatorio']
  className?: string
}) {
  const [reel] = useState(createDateInputController)
  const etiqueta = useId()
  const [inicial] = useState(() => t.siguiente?.cuando ?? isoLocal(enDias(Date.now(), 1, '09:00')))
  const accion = t.siguiente?.accion ?? 'llamada'
  const reloj = Date.now()
  const rapidas: [string, string][] = [
    ['En una hora', isoLocal(new Date(Math.ceil((reloj + 60 * 60_000) / (15 * 60_000)) * 15 * 60_000))],
    ['Mañana 09:00', isoLocal(enDias(reloj, 1, '09:00'))],
    ['Lunes 10:00', isoLocal(enDias(reloj, (8 - new Date(reloj).getDay()) % 7 || 7, '10:00'))],
  ]
  // Vencida o no, igual que en su tarjeta (el mismo reloj de minuto en minuto).
  const dicha = t.siguiente ? enPalabras(t.siguiente, ahora) : null
  return (
    <Seccion titulo="Siguiente acción" className={className}>
      <div role="radiogroup" aria-label="Tipo de acción" className="flex flex-wrap gap-1.5">
        {(Object.keys(ACCIONES) as Accion[]).map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={accion === a}
            onClick={() => onAccion(t.id, a, inicial)}
            className={cx(
              'press h-8 cursor-pointer rounded-full px-3 text-[13px] font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]',
              accion === a ? 'bg-[#0088ff] text-white' : 'bg-current/8 hover:bg-current/12',
            )}
          >
            {ACCIONES[a]}
          </button>
        ))}
      </div>
      {/* Lo agendado, en palabras (y en voz, para un lector de pantalla, cada vez que cambia). */}
      <p aria-live="polite" className={cx('flex min-h-5 items-start gap-2 text-[13.5px] leading-5', dicha?.vencida ? 'font-medium text-[#d92d42] group-data-[glass-tone=dark]/glass:text-[#ff6b78]' : !dicha && 'opacity-60')}>
        <Ico icon={Calendar03Icon} size={15} className="mt-[3px] shrink-0" />
        <span>{dicha ? dicha.texto : 'Aún sin agendar: elige el día y la hora.'}</span>
      </p>
      <p id={etiqueta} className="sr-only">
        Fecha y hora de la siguiente acción
      </p>
      <div className="flex justify-center rounded-2xl bg-current/[0.04] py-1">
        {/* Sin la entrada de las ruedas: el diálogo ya entra con su propio movimiento, y la fecha debe
            leerse bien desde el primer cuadro (en un equipo lento la entrada se quedaba a medio camino). */}
        <GlassDateReel
          aria-labelledby={etiqueta}
          controller={reel}
          defaultValue={inicial}
          intro={false}
          minuteStep={15}
          hourCycle={24}
          locale="es-MX"
          onValueChange={(v) => v && onProgramar(t.id, v)}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {rapidas.map(([nombre, iso]) => (
          <button key={nombre} type="button" onClick={() => reel.setValue(iso)} className={cx(PILDORA, 'cursor-pointer')}>
            {nombre}
          </button>
        ))}
      </div>
      {/* El vidrio del interruptor se dibuja un poco más allá de su caja: el margen de abajo lo deja
          dentro del cuerpo (si no, el cuerpo se desplazaría unos píxeles de más, en vacío). */}
      <div className="pt-1 md:pb-9 [&_label]:text-current">
        {conVidrio ? (
          <Switch size="sm" checked={t.recordatorio} onChange={(v) => onRecordatorio(t.id, v)} label="Recordatorio" description="Te avisa 30 minutos antes" color="#0088ff" />
        ) : (
          <Interruptor checked={t.recordatorio} onChange={(v) => onRecordatorio(t.id, v)} label="Recordatorio" description="Te avisa 30 minutos antes" color="#0088ff" />
        )}
      </div>
    </Seccion>
  )
}

/**
 * «Mover a…»: un menú plano, como los demás botones del panel. Un control de vidrio dentro del
 * diálogo de vidrio no pinta el panel sino la página de atrás, nítida (el texto de las tarjetas se
 * asomaba por el botón): adentro del panel, los controles van planos.
 */
function MoverA({ t, onMover }: { t: Trato; onMover: DialogoProps['onMover'] }) {
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  return (
    <span ref={setAncla} className="inline-flex">
      <Menu>
        <MenuTrigger
          aria-label={`Mover ${t.empresa} a otra etapa`}
          className="press inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-current/8 px-4 text-[14px] font-semibold whitespace-nowrap outline-none hover:bg-current/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF] data-[open]:bg-current/14"
        >
          <Ico icon={MoveIcon} size={16} />
          Mover a…
        </MenuTrigger>
        <MenuContent
          data-crm-menu=""
          side="top"
          align="start"
          sideOffset={8}
          className="min-w-56 origin-(--transform-origin) rounded-2xl border border-border bg-surface p-1.5 text-[14px] text-foreground shadow-[0_24px_60px_-18px_rgb(0_0_0/0.5)] outline-none transition-[opacity,scale] duration-150 ease-out data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 motion-reduce:transition-none"
        >
          {ETAPAS.map((e) => {
            const actual = e.id === t.etapa
            return (
              <MenuItem
                key={e.id}
                disabled={actual}
                label={e.nombre}
                aria-label={actual ? `${e.nombre}, etapa actual` : e.nombre}
                onSelect={() => onMover(t.id, e.id, ancla)}
                className="flex h-10 cursor-pointer items-center gap-2.5 rounded-xl px-3 font-medium whitespace-nowrap outline-none select-none data-[disabled]:cursor-default data-[disabled]:text-muted-foreground data-[highlighted]:bg-muted"
              >
                <Punto color={e.color} />
                <span className="flex-1">{e.nombre}</span>
                {actual && (
                  <span className="inline-flex items-center gap-1 text-[12px]">
                    <Ico icon={Tick02Icon} size={14} />
                    Actual
                  </span>
                )}
              </MenuItem>
            )
          })}
        </MenuContent>
      </Menu>
    </span>
  )
}

/** Perder un trato: el motivo, y mantener presionado para confirmarlo (no se pierde de un clic). */
function Perder({ t, onCancelar, onPerder }: { t: Trato; onCancelar: () => void; onPerder: DialogoProps['onPerder'] }) {
  const [motivo, setMotivo] = useState<string | null>(null)
  const [avance, setAvance] = useState(0)
  const [pista, setPista] = useState(false)
  const ref = useHold<HTMLButtonElement>({
    duration: 1300,
    strength: 0.9,
    onProgress: setAvance,
    onCancel: (p) => {
      setAvance(0)
      if (p < 0.4) setPista(true)
    },
    onDone: () => {
      setPista(false)
      if (ref.current && motivo) onPerder(t.id, motivo, ref.current)
    },
  })
  const R = 9
  const C = 2 * Math.PI * R
  return (
    <div className="-mx-1 flex flex-col gap-3 rounded-[24px] bg-current/[0.06] p-3.5" role="group" aria-label="Marcar como perdido">
      <p className="text-[14px] font-semibold">¿Por qué se perdió {t.empresa}?</p>
      <div role="radiogroup" aria-label="Motivo" className="flex flex-wrap gap-1.5">
        {MOTIVOS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={motivo === m}
            onClick={() => {
              setMotivo(m)
              setPista(false)
            }}
            className={cx(
              'press h-8 cursor-pointer rounded-full px-3 text-[13px] font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]',
              motivo === m ? 'bg-[#e0364b] text-white' : 'bg-current/8 hover:bg-current/12',
            )}
          >
            {m}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onCancelar}
          className="press inline-flex h-10 cursor-pointer items-center rounded-full bg-current/8 px-4 text-[14px] font-semibold outline-none hover:bg-current/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF]"
        >
          Cancelar
        </button>
        <button
          ref={ref}
          type="button"
          disabled={!motivo}
          onPointerEnter={(e) => motivo && warmTurn(e.currentTarget)}
          onFocus={(e) => motivo && warmTurn(e.currentTarget)}
          aria-label={motivo ? `Marcar ${t.empresa} como perdido: mantén presionado` : 'Elige un motivo para marcarlo como perdido'}
          className="press relative ml-auto inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[#e0364b] pr-4 pl-1.5 text-[14px] font-semibold whitespace-nowrap text-white outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3291FF] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span className="relative grid size-7 place-items-center">
            <svg viewBox="0 0 24 24" className="absolute inset-0 size-7" aria-hidden>
              <circle cx="12" cy="12" r={R} fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth="2" />
              <circle cx="12" cy="12" r={R} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - avance)} transform="rotate(-90 12 12)" />
            </svg>
            <Ico icon={Delete02Icon} size={12} stroke={2} />
          </span>
          <span aria-live="polite">{!motivo ? 'Elige un motivo' : pista ? 'Mantén presionado' : 'Mantén para confirmar'}</span>
        </button>
      </div>
    </div>
  )
}
