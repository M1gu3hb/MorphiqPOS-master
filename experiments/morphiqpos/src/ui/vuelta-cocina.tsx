import { Alert02Icon, ChefHatIcon, Dish01Icon, Tick02Icon } from '@hugeicons/core-free-icons'

import { faseDeComanda, hechasDe, porHacerDe, type Comanda } from '~/data/cocina'
import type { CocinaDeMesa } from '~/data/salon'
import { momento } from '~/momentos'
import { seMueve } from '~/site/prefs'
import { mesaEnFrase } from '~/site/nombres'
import { nombreDeMesa, reintentarEnvio, servirComanda } from '~/site/sesion'

import { cx } from './base'
import { Boton } from './controles'
import { EstadoVuelta, Recorrido, Sello, type Dicho } from './idavuelta'

// La ida y vuelta de una comanda con cocina, como la ve quien la mandó: en su comanda, en el detalle de su mesa y
// en la muestra de piezas. Las palabras son de restaurante y siempre dicen lo que se sabe, no lo que se supone.

export const ICONO_COCINA = ChefHatIcon
export const ICONO_PASE = Dish01Icon

export const piezasTexto = (n: number) => (n === 1 ? '1 pieza' : `${n} piezas`)
export const piezasDeComanda = (c: Comanda) => c.piezas.reduce((n, p) => n + p.cantidad, 0)

const minutos = (desde: number, ahora = Date.now()) => Math.max(0, Math.floor((ahora - desde) / 60_000))
/** «hace un momento», «hace 3 min». */
export const hace = (desde: number) => {
  const m = minutos(desde)
  return m < 1 ? 'hace un momento' : `hace ${m}\u00a0min`
}
const lleva = (desde: number) => {
  const m = minutos(desde)
  return m < 1 ? 'menos de 1\u00a0min' : `${m}\u00a0min`
}

/** Lo que se dice de una comanda, según en qué va. */
export function diceCocina(c: Comanda): Dicho {
  const n = piezasDeComanda(c)
  switch (faseDeComanda(c)) {
    case 'enviando':
      return c.envio!.intento > 1 ? { titulo: 'Reintentando…', detalle: 'Es la misma comanda: no se duplica.' } : { titulo: 'Enviando a cocina…', detalle: piezasTexto(n) }
    case 'fallo':
      return c.envio!.fallo === 'sinConexion'
        ? { titulo: 'Sin conexión: no salió', detalle: 'Se manda sola cuando vuelva la red.', tono: 'alerta' }
        : { titulo: 'Cocina no contesta', detalle: 'No se sabe si llegó. Reintentar no la duplica.', tono: 'alerta' }
    case 'recibido':
      return c.yaEstaba ? { titulo: 'Ya estaba en cocina', detalle: 'Llegó desde el primer envío: no se duplicó.' } : { titulo: 'Llegó a cocina', detalle: `${piezasTexto(n)} · aún no la empiezan` }
    case 'encurso': {
      const hechas = hechasDe(c)
      // Su respuesta se había perdido: cocina la tenía y ya la empezó. Se dice antes de volver a contar piezas.
      if (c.yaEstaba && hechas === 0) return { titulo: 'Ya estaba en cocina', detalle: 'Llegó desde el primer envío y ya la preparan: no se duplicó.' }
      return { titulo: 'En preparación', detalle: `${hechas} de ${porHacerDe(c)} ${hechas === 1 ? 'lista' : 'listas'} · ${lleva(c.entro)}` }
    }
    case 'listo':
      return { titulo: 'Lista para servir', detalle: `Salió de cocina ${hace(c.salio!)}`, tono: 'bien' }
  }
}

/** Cómo lo lee un lector de pantalla en el recorrido (la línea de estado lo dice entero). */
const leeCocina = (c: Comanda) => `${nombreDeMesa(c.mesa)}, de quien la mandó a cocina y al pase: ${diceCocina(c).titulo.replace('…', '')}`

/**
 * Lo que anuncian sus regiones vivas: lo mismo, sin los minutos (cambian cada minuto y se releería todo). Así sólo
 * suena cuando cambia la fase o cuántas van listas.
 */
function anuncioDe(c: Comanda) {
  const d = diceCocina(c)
  const fase = faseDeComanda(c)
  if (fase === 'listo') return d.titulo
  if (fase === 'encurso' && !(c.yaEstaba && hechasDe(c) === 0)) {
    const hechas = hechasDe(c)
    return `${d.titulo}. ${hechas} de ${porHacerDe(c)} ${hechas === 1 ? 'lista' : 'listas'}`
  }
  return typeof d.detalle === 'string' ? `${d.titulo}. ${d.detalle}` : d.titulo
}

export const avanceDe = (c: { hechas: number; total: number }) => (c.total ? c.hechas / c.total : 0)

/**
 * La cabecera de una ronda que salió a cocina: su recorrido y lo que dice, con lo que se puede hacer en cada caso:
 * «Reintentar» si no llegó y «Servida» cuando está lista. `espera`: lo que tarda la gota en traer el envío.
 */
export function RondaCocina({ c, espera, talla, className }: { c: Comanda; espera?: number; talla?: 'normal' | 'chica'; className?: string }) {
  const fase = faseDeComanda(c)
  const dicho = diceCocina(c)
  const dice = anuncioDe(c)
  return (
    <div className={cx('a-ronda-cab grid gap-2.5', className)}>
      <Recorrido fase={fase} avance={avanceDe({ hechas: hechasDe(c), total: porHacerDe(c) })} receptor={ICONO_COCINA} final={ICONO_PASE} dice={leeCocina(c)} ronda={c.id} espera={espera} talla={talla} />
      {/* Las regiones vivas van aparte y siempre montadas; lo que no llegó es un fallo: alerta. */}
      <p role="status" aria-atomic="true" className="sr-only">
        {fase === 'fallo' ? '' : dice}
      </p>
      <p role="alert" aria-atomic="true" className="sr-only">
        {fase === 'fallo' ? dice : ''}
      </p>
      <div>
        <EstadoVuelta
          dicho={dicho}
          clave={`${fase}-${c.envio?.intento ?? 0}`}
          alReintentar={
            fase === 'fallo'
              ? () => {
                  momento('enviar')
                  reintentarEnvio(c.id)
                }
              : undefined
          }
          accion={
            fase === 'listo' && (
              <Boton
                talla="chico"
                antes={Tick02Icon}
                data-sonido="ninguno"
                aria-label={`Servida: ${mesaEnFrase(c.mesa)}`}
                onClick={(e) => {
                  servirComanda(c.id)
                  momento('servida', { desde: e.currentTarget })
                }}
              >
                Servida
              </Boton>
            )
          }
        />
      </div>
    </div>
  )
}

/** El recorrido de una ronda que está en pantalla, aunque haya quedado fuera de la vista de su lista. */
const cabeceraDe = (id: string) => [...document.querySelectorAll<HTMLElement>(`.a-rec[data-ronda="${CSS.escape(id)}"]`)].find((el) => el.getClientRects().length > 0)?.closest<HTMLElement>('.a-ronda-cab') ?? null

/** ¿Se ve ahora mismo el recorrido de esta ronda? (En pantalla y dentro de lo que su lista deja ver.) */
export function rondaALaVista(id: string): HTMLElement | null {
  const cab = cabeceraDe(id)
  if (!cab) return null
  const r = cab.getBoundingClientRect()
  const lista = cab.closest<HTMLElement>('[data-lista-comanda]')?.getBoundingClientRect()
  const arriba = Math.max(0, lista?.top ?? 0)
  const abajo = Math.min(window.innerHeight, lista?.bottom ?? window.innerHeight)
  return r.top + 12 < abajo && r.bottom - 12 > arriba ? cab : null
}

/** ¿La comanda de esta ronda está abierta aquí, aunque su recorrido haya quedado fuera de la vista? */
export const rondaEnSuLista = (id: string) => !!cabeceraDe(id)?.closest('[data-lista-comanda]')

/**
 * Deja a la vista la cabecera de una ronda dentro de la lista de la comanda (se mueve la lista, no la página).
 * Devuelve si había a dónde ir.
 */
export function mostrarRonda(id: string) {
  const cab = cabeceraDe(id)
  const lista = cab?.closest<HTMLElement>('[data-lista-comanda]')
  if (!cab || !lista) return false
  const r = cab.getBoundingClientRect()
  const o = lista.getBoundingClientRect()
  const top = r.top < o.top + 8 ? r.top - o.top - 8 : r.bottom > o.bottom - 8 ? Math.min(r.top - o.top - 8, r.bottom - o.bottom + 16) : 0
  if (Math.abs(top) > 1) lista.scrollBy({ top, behavior: seMueve() ? 'smooth' : 'auto' })
  return true
}

/** Lo que una mesa tiene en cocina, en una cuenta de vidrio (el mapa, la píldora, un renglón). */
export function SelloCocina({ de, talla, className }: { de: Pick<CocinaDeMesa, 'fase' | 'hechas' | 'total'>; talla?: 'chica' | 'normal' | 'grande'; className?: string }) {
  return <Sello fase={de.fase} avance={avanceDe(de)} icono={ICONO_COCINA} final={ICONO_PASE} fallo={Alert02Icon} talla={talla} className={className} />
}

/** Lo mismo, en pocas palabras: para el dato de una mesa y lo que lee el lector de pantalla. */
export const cocinaEnCorto: Record<CocinaDeMesa['fase'], string> = {
  enviando: 'va a cocina',
  fallo: 'no llegó a cocina',
  recibido: 'llegó a cocina',
  encurso: 'en preparación',
  listo: 'lista para servir',
}
