import { Cancel01Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'

import { BIBLIOTECA, type Receta } from '~/sonido/biblioteca'
import { buscarSonidos, leQuedan } from '~/sonido/buscar'
import { FAMILIAS, type Familia } from '~/sonido/mapa'
import { Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'

import type { Sonidos } from './sonidos-estado'

// LA CAJA DE SONIDOS: cada sonido es una tecla. Primero los que le quedan al momento y luego toda la biblioteca, por familia.
// Las flechas van de tecla en tecla y suenan; Enter pone, y otra vez Enter pasa al siguiente.

type Parte = 'suyos' | Familia
type Tramo = Readonly<{ parte: Parte; nombre: string; recetas: readonly Receta[] }>

/** La tecla de arriba o de abajo: la más cercana del renglón vecino. */
function vecina(todas: HTMLElement[], de: HTMLElement, baja: boolean) {
  const { left, top } = de.getBoundingClientRect()
  const otras = todas.map((t) => [t, t.getBoundingClientRect()] as const).filter(([, r]) => (baja ? r.top > top + 8 : r.top < top - 8))
  const alto = baja ? Math.min(...otras.map(([, r]) => r.top)) : Math.max(...otras.map(([, r]) => r.top))
  const renglon = otras.filter(([, r]) => Math.abs(r.top - alto) < 8).sort(([, x], [, y]) => Math.abs(x.left - left) - Math.abs(y.left - left))
  return renglon[0]?.[0]
}
/** En el teléfono se desplaza la página; en lo demás, la caja. */
const vaSola = (caja: HTMLElement) => getComputedStyle(caja).overflowY !== 'visible'
const irArriba = (caja: HTMLElement) => (vaSola(caja) ? caja : window).scrollTo({ top: 0 })
/** En qué tramo se va, y saltar a otro. */
function useTramos(caja: RefObject<HTMLDivElement | null>, tramos: readonly Tramo[]) {
  const [aqui, setAqui] = useState<Parte>(tramos[0]?.parte ?? 'suyos')
  const partes = tramos.map((t) => t.parte).join()
  const tapa = () => {
    const c = caja.current!
    const sola = vaSola(c)
    return { sola, borde: sola ? c.getBoundingClientRect().top : (c.closest('.sn-caja')?.querySelector('.sn-fija')?.getBoundingClientRect().bottom ?? 0) }
  }
  useEffect(() => {
    let cuadro = 0
    const mira = () => {
      cuadro ||= requestAnimationFrame(() => {
        cuadro = 0
        if (!caja.current) return
        // Guardada (en el teléfono, detrás de los momentos) no mide nada: al abrirse empieza por el primero.
        if (!caja.current.offsetHeight) return setAqui(partes.split(',')[0] as Parte)
        const { borde } = tapa()
        const ya = [...caja.current.querySelectorAll<HTMLElement>('[data-tramo]')].filter((t) => t.getBoundingClientRect().top <= borde + 40)
        setAqui((ya.at(-1)?.dataset.tramo as Parte | undefined) ?? (partes.split(',')[0] as Parte))
      })
    }
    mira()
    window.addEventListener('scroll', mira, { capture: true, passive: true })
    return () => {
      cancelAnimationFrame(cuadro)
      window.removeEventListener('scroll', mira, { capture: true })
    }
  }, [partes])
  const saltar = (p: Parte) => {
    const a = caja.current?.querySelector<HTMLElement>(`[data-tramo=${p}]`)
    if (!a) return
    const { sola, borde } = tapa()
    const top = a.getBoundingClientRect().top - borde - (sola ? 0 : 8)
    ;(sola ? caja.current! : window).scrollBy({ top })
    setAqui(p)
  }
  return { aqui, saltar }
}

export function Caja({ s }: { s: Sonidos }) {
  const caja = useRef<HTMLDivElement>(null)
  const busca = useRef<HTMLInputElement>(null)
  const pide = s.q.trim()
  // El que ya tenía al llegar también está entre los sugeridos. El que se acaba de poner, no: empujaría las teclas bajo el dedo.
  const [llego, setLlego] = useState({ id: s.id, actual: s.actual })
  if (llego.id !== s.id) setLlego({ id: s.id, actual: s.actual })
  const alLlegar = llego.id === s.id ? llego.actual : s.actual
  const tramos = useMemo<Tramo[]>(() => {
    const estantes = buscarSonidos(pide).map(({ familia, recetas }) => ({ parte: familia, nombre: FAMILIAS[familia].nombre, recetas }))
    return pide ? estantes : [{ parte: 'suyos', nombre: 'Sugeridos', recetas: [...new Set([...leQuedan(s.id, s.familia), alLlegar])] }, ...estantes]
  }, [pide, s.id, s.familia, alLlegar])
  const { aqui, saltar } = useTramos(caja, tramos)

  // Otro momento empieza por sus sugeridos. Si se venía con el teclado, el foco se queda en las teclas.
  const antes = useRef(s.id)
  const conTeclado = useRef(false)
  useEffect(() => {
    if (antes.current === s.id) return
    antes.current = s.id
    if (!pide) irArriba(caja.current!)
    if (conTeclado.current) caja.current!.querySelector<HTMLElement>('.sn-tecla[tabindex="0"]')?.focus({ preventScroll: true })
    conTeclado.current = false
  }, [s.id, pide])

  // «/» busca, desde donde sea.
  useEffect(() => {
    const oye = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== '/' || (ev.target as Element | null)?.closest?.('input, textarea, dialog')) return
      ev.preventDefault()
      busca.current?.focus()
    }
    window.addEventListener('keydown', oye)
    return () => window.removeEventListener('keydown', oye)
  }, [])

  const teclas = () => [...(caja.current?.querySelectorAll<HTMLElement>('.sn-tecla') ?? [])]
  const alTeclear = (ev: KeyboardEvent<HTMLElement>) => {
    const de = (ev.target as Element).closest<HTMLElement>('.sn-tecla')
    if (!de) return
    if (ev.key === 'Enter') {
      ev.preventDefault()
      if (ev.repeat) return
      conTeclado.current = true
      s.al.poner()
      return
    }
    const todas = teclas()
    const i = todas.indexOf(de)
    const a = { ArrowRight: todas[i + 1], ArrowLeft: todas[i - 1], ArrowDown: vecina(todas, de, true), ArrowUp: vecina(todas, de, false), Home: todas[0], End: todas.at(-1) }[ev.key]
    if (!ev.key.startsWith('Arrow') && ev.key !== 'Home' && ev.key !== 'End') return
    ev.preventDefault()
    if (!a) return void (ev.key === 'ArrowUp' && busca.current?.focus())
    a.focus()
    s.al.probar(a.dataset.receta as Receta)
  }
  // Una sola parada de Tab: la que suena en su primer lugar.
  const parada = tramos.find((t) => t.recetas.includes(s.ve))?.parte ?? tramos[0]?.parte

  return (
    <>
      <div className="sn-barra">
        <search className="cf-busca a-hundido">
          <Ico icon={Search01Icon} size={19} />
          <input
            ref={busca}
            type="search"
            value={s.q}
            placeholder="Buscar un sonido"
            aria-label="Buscar un sonido"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={40}
            onChange={(ev) => s.al.buscar(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Escape' && s.q) {
                ev.stopPropagation()
                s.al.buscar('')
              }
              if (ev.key !== 'Enter' && ev.key !== 'ArrowDown') return
              ev.preventDefault()
              const primera = teclas()[0]
              primera?.focus()
              if (primera) s.al.probar(primera.dataset.receta as Receta)
            }}
          />
          {s.q && (
            <button
              type="button"
              aria-label="Borrar lo escrito"
              onClick={() => {
                s.al.buscar('')
                busca.current?.focus()
              }}
            >
              <Ico icon={Cancel01Icon} size={17} />
            </button>
          )}
        </search>
        {tramos.length > 0 && (
          <div className="sn-saltos a-desliza-x">
            <Segmentado etiqueta="Ir a" talla="md" opciones={tramos.map((t) => ({ value: t.parte, label: t.nombre }))} valor={tramos.some((t) => t.parte === aqui) ? aqui : tramos[0]!.parte} alCambiar={saltar} />
          </div>
        )}
      </div>
      <div ref={caja} className="sn-teclas a-desliza" onKeyDown={alTeclear}>
        {tramos.map((t) => (
          <section key={t.parte} data-tramo={t.parte} aria-label={t.nombre}>
            <h3>{t.nombre}</h3>
            <div>
              {t.recetas.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="sn-tecla"
                  data-receta={r}
                  data-sonido="ninguno"
                  data-oye={r === s.ve ? '' : undefined}
                  aria-pressed={r === s.actual}
                  tabIndex={(parada === t.parte && r === (t.recetas.includes(s.ve) ? s.ve : t.recetas[0])) ? 0 : -1}
                  onPointerDown={() => s.al.alistar(r)}
                  onClick={() => s.al.probar(r)}
                >
                  {BIBLIOTECA[r].nombre}
                </button>
              ))}
            </div>
          </section>
        ))}
        {!tramos.length && <p className="sn-nada">Ningún sonido se llama así.</p>}
      </div>
    </>
  )
}
