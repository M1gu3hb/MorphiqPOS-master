import { AlertCircleIcon, PrinterCheckIcon, PrinterIcon, PrinterOffIcon, WifiDisconnected01Icon } from '@hugeicons/core-free-icons'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'

import { momento } from '~/momentos'
import { seMueve, usePrefs } from '~/site/prefs'
import { CURVAS, IMPRESION, RESORTES, resorteCss } from '~/tokens'

import { cx, Ico } from './base'
import { EstadoVuelta } from './idavuelta'
import { usePapel, type ControlImpresora, type FalloImpresora } from './impresora'

// La impresión que se ve: una ranura de vidrio de la que sale el papel. Mientras imprime sólo se ve la última
// parte (lo de arriba se pierde en un difuminado); al cortar, el ticket cae completo, tal como quedó.
// Si la impresora falla con papel afuera, el papel se regresa a la ranura y aparece «Reintentar».
//
// La vista sigue al estado de `useImpresora` (ui/impresora.ts) y nunca se adelanta: el papel sale a paso de
// impresora y, si llega al final antes de que la impresora confirme, espera con la cola adentro; si la
// confirmación llega antes, termina de salir y entonces corta.
// En «calma» nada se mueve: el estado se lee en el pie y el ticket aparece con un fundido al imprimirse.

type Vista =
  /** Sin papel afuera: la hoja está guardada dentro de la ranura. */
  | 'vacia'
  /** El ticket anterior se va hacia arriba (se lo llevan) porque se imprime otro. */
  | 'arranca'
  /** El papel sale, espera o se regresa: sólo se ve la última parte. */
  | 'sale'
  /** Se cortó: la ventana crece y el ticket cae completo. */
  | 'cortando'
  /** El ticket entero, quieto, sobre la ranura. */
  | 'suelta'

export const FALLOS: Record<FalloImpresora, { titulo: string; detalle: string; icono: typeof PrinterIcon }> = {
  sinConexion: { titulo: 'La impresora no contesta', detalle: 'Revisa que esté prendida y conectada.', icono: WifiDisconnected01Icon },
  tapaAbierta: { titulo: 'La tapa está abierta', detalle: 'Ciérrala hasta que haga clic.', icono: PrinterOffIcon },
  sinPapel: { titulo: 'Se acabó el papel', detalle: 'Pon un rollo nuevo.', icono: AlertCircleIcon },
  sinImpresora: { titulo: 'La app no tiene impresora', detalle: 'Elígela en los ajustes de la app y vuelve a intentar.', icono: PrinterOffIcon },
}

const ty = (y: number) => `translateY(${y}px)`

/** El aire (px) que queda sobre el `tope` de la impresión cuando la página lo sube hasta el borde. */
const AIRE_TOPE = 16

export function Impresion({
  control,
  papel,
  etiqueta,
  reposo = 'nada',
  nombre = 'Impresora de la barra',
  impreso = 'Ticket impreso',
  tope,
  className,
}: {
  control: ControlImpresora
  /** El contenido del ticket (va dentro del papel). */
  papel: ReactNode
  /** Cómo se llama el ticket para el lector de pantalla, p. ej. «Ticket MP-4182». */
  etiqueta: string
  /** Lo que se ve sin trabajo: nada (Cobrar) o el último ticket ya impreso sobre su ranura (el recibo). */
  reposo?: 'nada' | 'ticket'
  nombre?: string
  /** El aviso al terminar, con lo que salió: «Ticket impreso», «Corte impreso». */
  impreso?: string
  /** Lo que no debe salirse por arriba cuando la página baja a seguir el papel (p. ej. la acción que sigue). */
  tope?: RefObject<HTMLElement | null>
  className?: string
}) {
  const { fase, fallo, trabajo, intento, vistaLista } = control
  const calma = usePrefs().movimiento === 'calma'
  const caja = useRef<HTMLDivElement>(null)
  const boca = useRef<HTMLDivElement>(null)
  const hoja = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState<Vista>(reposo === 'ticket' ? 'suelta' : 'vacia')
  const [corte, setCorte] = useState(0)
  const [aparece, setAparece] = useState(0)
  const vistaRef = useRef(vista)
  const faseRef = useRef(fase)
  faseRef.current = fase
  // Cada intento es una generación: lo que quedó corriendo de una anterior ya no mueve nada.
  const gen = useRef(0)
  const enCurso = useRef(false)
  const subio = useRef(false)
  const anims = useRef<{ alto?: Animation; hoja?: Animation }>({})

  const ponVista = (v: Vista) => {
    vistaRef.current = v
    if (boca.current) boca.current.dataset.vista = v
    setVista(v)
  }

  /** Deja todo donde está a media animación (para seguir desde ahí) y devuelve el alto y la posición. */
  const congelar = () => {
    const b = boca.current!
    const h = hoja.current!
    const alto = b.getBoundingClientRect().height
    const cs = getComputedStyle(h)
    const y = cs.transform === 'none' ? 0 : new DOMMatrixReadOnly(cs.transform).m42
    const op = cs.opacity
    anims.current.alto?.cancel()
    anims.current.hoja?.cancel()
    b.style.height = `${alto}px`
    h.style.transform = ty(y)
    h.style.opacity = op
    return { alto, y }
  }

  /** La ventana va a un alto con el resorte de la impresión (lo final queda puesto aunque se cancele). */
  const llevarAlto = (de: number, a: number) => {
    const b = boca.current!
    b.style.height = `${a}px`
    if (!seMueve() || Math.abs(a - de) < 0.5) return Promise.resolve()
    const { curva, ms } = resorteCss(RESORTES[IMPRESION.resorte])
    const an = b.animate([{ height: `${de}px` }, { height: `${a}px` }], { duration: ms, easing: curva })
    anims.current.alto = an
    return an.finished.then(
      () => {
        // Ya mide lo que iba a medir: el lugar apartado (ver `asomar`) sobra.
        if (caja.current) caja.current.style.minHeight = ''
      },
      () => undefined,
    )
  }

  /** La hoja va de un cuadro a otro (lo final queda puesto aunque se cancele). */
  const moverHoja = (de: Keyframe, a: Keyframe, duracion: number, easing: string) => {
    const h = hoja.current!
    if (a.transform) h.style.transform = String(a.transform)
    if (a.opacity !== undefined) h.style.opacity = String(a.opacity)
    const an = h.animate([de, a], { duration: Math.max(1, duracion), easing })
    anims.current.hoja = an
    return an.finished.then(
      () => true,
      () => false,
    )
  }

  /**
   * Si lo que va a crecer se sale de la vista, su contenedor lo sigue (la página, o el panel). Antes se aparta
   * el lugar (min-height): si no, el desplazamiento suave se queda corto porque todavía no mide lo que va a
   * medir. `scrollIntoView` respeta el scroll-padding de la página (la barra flotante tapa el pie).
   */
  const asomar = (crece: number) => {
    const c = caja.current
    if (!c) return
    if (crece > 0) c.style.minHeight = `${c.getBoundingClientRect().height + crece}px`
    const behavior = seMueve() ? 'smooth' : 'auto'
    const t = tope?.current
    if (!t) return c.scrollIntoView({ block: 'nearest', behavior })
    // Con `tope`, la página baja lo que bajaría sola, pero sin pasar de donde `tope` toca el borde de arriba.
    const y0 = window.scrollY
    c.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    const y1 = window.scrollY
    window.scrollTo({ top: y0, behavior: 'instant' })
    const limite = y0 + t.getBoundingClientRect().top - AIRE_TOPE
    window.scrollTo({ top: y1 > y0 ? Math.max(y0, Math.min(y1, limite)) : y1, behavior })
  }

  /** La impresora mueve papel: se abre la ventana (y se va el ticket anterior) y el papel sale a paso constante. */
  const sacar = async (g: number) => {
    const h = hoja.current!
    const T = h.offsetHeight
    const V = Math.min(T, IMPRESION.ventana)
    enCurso.current = true
    subio.current = false
    if (!seMueve()) return
    const { alto, y } = congelar()
    const tareas: Promise<unknown>[] = []
    if (vistaRef.current === 'suelta' || vistaRef.current === 'cortando') {
      ponVista('arranca')
      tareas.push(moverHoja({ transform: ty(y), opacity: 1 }, { transform: ty(y - 22), opacity: 0 }, IMPRESION.arranca, CURVAS.salida))
    }
    // El papel arranca cuando el ticket anterior ya se fue y la ventana va casi abierta (a media curva del
    // resorte ya recorrió casi todo: lo que falta no se nota con el papel subiendo).
    void llevarAlto(alto, V)
    tareas.push(new Promise((r) => window.setTimeout(r, resorteCss(RESORTES[IMPRESION.resorte]).ms * IMPRESION.abreAntes)))
    asomar(V - alto)
    await Promise.all(tareas)
    if (g !== gen.current) return
    // El papel nuevo arranca guardado en la ranura.
    anims.current.hoja?.cancel()
    h.style.opacity = '1'
    h.style.transform = ty(T)
    ponVista('sale')
    const ok = await moverHoja({ transform: ty(T) }, { transform: ty(IMPRESION.cola) }, ((trabajo?.ms ?? 1800) * (T - IMPRESION.cola)) / T, 'linear')
    if (!ok || g !== gen.current) return
    subio.current = true
    if (faseRef.current === 'impreso') void cortar(g)
  }

  /** La impresora confirmó: sale la cola en blanco, corta, y el ticket cae completo. */
  const cortar = async (g: number) => {
    const h = hoja.current!
    const T = h.offsetHeight
    if (!(await moverHoja({ transform: ty(IMPRESION.cola) }, { transform: ty(0) }, IMPRESION.colaMs, 'linear')) || g !== gen.current) return
    setCorte((c) => c + 1)
    ponVista('cortando')
    momento('ticket', { desde: h })
    const { alto } = congelar()
    const final = T + IMPRESION.hueco
    asomar(final - alto)
    await Promise.all([moverHoja({ transform: ty(0) }, { transform: ty(-IMPRESION.hueco) }, 220, CURVAS.salida), llevarAlto(alto, final)])
    if (g !== gen.current) return
    soltar()
  }

  /** El ticket entero, quieto: la ventana vuelve a medir lo que mida su contenido. */
  const soltar = () => {
    const b = boca.current!
    const h = hoja.current!
    anims.current.alto?.cancel()
    anims.current.hoja?.cancel()
    b.style.height = ''
    h.style.transform = ''
    h.style.opacity = ''
    if (caja.current) caja.current.style.minHeight = ''
    enCurso.current = false
    ponVista('suelta')
    control.vistaTermino()
  }

  /** La impresora falló: si había papel afuera se regresa a la ranura y la ventana se cierra. */
  const regresar = async (g: number) => {
    enCurso.current = false
    const v = vistaRef.current
    if (v === 'suelta' || v === 'cortando') return control.vistaTermino()
    const h = hoja.current!
    const T = h.offsetHeight
    if (!seMueve()) {
      ponVista('vacia')
      boca.current!.style.height = '0px'
      control.vistaTermino()
      return
    }
    const { alto, y } = congelar()
    if (v === 'sale' && T - y > 1) {
      const ms = Math.min(IMPRESION.regresaMax, Math.max(IMPRESION.regresaMin, (T - y) * IMPRESION.regresaPorPx))
      await moverHoja({ transform: ty(y) }, { transform: ty(T) }, ms, CURVAS.vaiven)
      if (g !== gen.current) return
    }
    ponVista('vacia')
    h.style.opacity = '1'
    h.style.transform = ty(T)
    // «Reintentar» aparece con el papel ya adentro; la ventana termina de cerrarse mientras.
    control.vistaTermino()
    await llevarAlto(alto, 0)
  }

  // Al montar: sin ticket, la ventana empieza cerrada y la hoja guardada en la ranura.
  useLayoutEffect(() => {
    if (reposo === 'ticket') return
    boca.current!.style.height = '0px'
    hoja.current!.style.transform = ty(hoja.current!.offsetHeight)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // La vista sigue a la impresora.
  useLayoutEffect(() => {
    if (fase === 'enviando') {
      gen.current++
      enCurso.current = false
      subio.current = false
    } else if (fase === 'imprimiendo') {
      if (!enCurso.current) void sacar(gen.current)
    } else if (fase === 'impreso') {
      if (!seMueve()) {
        // Sin movimiento: el ticket aparece entero con un fundido.
        soltar()
        setAparece((n) => n + 1)
        momento('ticket', { desde: hoja.current })
      } else if (!enCurso.current) void sacar(gen.current)
      else if (subio.current) void cortar(gen.current)
      // Si todavía sube, `sacar` corta al llegar.
    } else if (fase === 'fallo') {
      momento('error', { desde: boca.current })
      void regresar(++gen.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, intento, trabajo?.id])

  useLayoutEffect(
    () => () => {
      // Se salió a media impresión: lo que venía después ya no tiene papel que mover.
      gen.current++
      anims.current.alto?.cancel()
      anims.current.hoja?.cancel()
    },
    [],
  )

  const legible = vista === 'suelta'
  const f = fallo ? FALLOS[fallo] : null
  const pie =
    fase === 'enviando'
      ? { icono: PrinterIcon, titulo: intento > 1 ? 'Reintentando…' : 'Enviando a la impresora…', detalle: nombre }
      : fase === 'imprimiendo' || (fase === 'impreso' && !vistaLista)
        ? { icono: PrinterIcon, titulo: 'Imprimiendo…', detalle: nombre }
        : fase === 'impreso'
          ? { icono: PrinterCheckIcon, titulo: impreso, detalle: `${nombre} · listo para entregar` }
          : f
            ? { icono: f.icono, titulo: f.titulo, detalle: f.detalle }
            : null

  const ancho = usePapel()
  return (
    <div
      ref={caja}
      className={cx('a-impresion', className)}
      data-papel={ancho}
      data-fase={fase}
      data-calma={calma ? '' : undefined}
      data-entra={reposo === 'nada' ? '' : undefined}
      style={{ '--a-impresion-fundido': `${IMPRESION.fundido}px` } as CSSProperties}
    >
      <div ref={boca} className="a-impresion-boca" data-vista={vista}>
        <div ref={hoja} className="a-impresion-hoja" key={aparece} data-aparece={aparece ? '' : undefined}>
          <div className="s-recibo-sombra">
            <article className="s-recibo" aria-label={legible ? etiqueta : undefined} aria-hidden={legible ? undefined : true}>
              {papel}
            </article>
          </div>
        </div>
      </div>
      <div aria-hidden className="a-ranura">
        <span className="a-ranura-rendija">
          <span key={corte} className="a-ranura-luz" data-corta={corte ? '' : undefined} />
        </span>
      </div>
      <div className="a-impresion-pie" data-abierto={pie ? '' : undefined}>
        <div className="a-impresion-pie-dentro">
          {/* Que no imprimió es alerta, en su propia región (montada de antemano); la del estado se calla mientras tanto. */}
          <p className="sr-only" role="alert">
            {fase === 'fallo' && pie ? [pie.titulo, pie.detalle].filter(Boolean).join('. ') : ''}
          </p>
          <div role="status" aria-live={fase === 'fallo' ? 'off' : 'polite'} aria-atomic="true">
            {pie && (
              <EstadoVuelta
                clave={`${pie.titulo}-${intento}`}
                className="a-impresion-estado"
                dicho={{ titulo: pie.titulo, detalle: pie.detalle, tono: fase === 'fallo' ? 'alerta' : undefined }}
                delante={<Ico icon={pie.icono} size={18} />}
                alReintentar={fase === 'fallo' && vistaLista ? control.reintentar : undefined}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
