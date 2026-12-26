import { Alert02Icon, DragDropVerticalIcon } from '@hugeicons/core-free-icons'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { CATEGORIAS, kilos, porCuanto, type Categoria, type Platillo } from '~/data/menu'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { useAlmacen } from '~/site/almacen'
import { mover, useLoDeLaCarta } from '~/site/carta'
import { MOTOR } from '~/site/datos/encendido'
import { fotoDe } from '~/site/fotos-carta'

import { cx, Ico, vars } from '../base'
import { NumeroEnSuLugar, type Deshacer } from '../en-su-lugar'
import { Estado } from '../estado'
import { alMantener } from '../mantener'
import { cambiarPrecio } from './cambiar-precio'
import { cuentasDe } from './cuentas'
import { CabeceraDeSeccion, OtraSeccion, QuitarSeccion, quitarSeccion, type PorQuitar } from './secciones-carta'

// La carta en lista: el precio se corrige en su renglón, el asa la acomoda y tocar el nombre abre su ficha. Al cambiar varios
// precios a la vez, cada renglón enseña cómo quedaría antes de que quede.

/** Debajo de esto el platillo deja poco: se dice. */
const DEJA_POCO = 55

export type EnLote = { nuevos: ReadonlyMap<string, number>; fuera: ReadonlySet<string>; alAlternar: (id: string) => void }

/** El precio que se ve es el de la primera medida; las demás cambian igual. En la demostración sólo cambia esa. */
function lasDemas({ medidas = [] }: Platillo) {
  if (!MOTOR || medidas.length < 2) return ''
  return medidas.length === 2 ? ' · y 1 medida más' : ` · y ${medidas.length - 1} medidas más`
}

/** Arrastrar por el asa (con el dedo, dejándolo quieto un momento): el renglón lo sigue y una raya dice dónde cae. Con el teclado, flechas. */
function useAcomodar(suyos: readonly Platillo[], d: Deshacer) {
  const lista = useRef<HTMLUListElement>(null)
  const [va, setVa] = useState<{ id: string; dy: number; antesDe: string | null; mueve: boolean } | null>(null)
  const asa = (p: Platillo) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return
      const y0 = e.clientY
      const desde = suyos.indexOf(p)
      const boton = e.currentTarget
      let filas: DOMRect[] = []
      const mueve = (ev: globalThis.PointerEvent) => {
        const antes = filas.findIndex((f) => ev.clientY < f.top + f.height / 2)
        const lugar = antes < 0 ? suyos.length : antes
        setVa({ id: p.id, dy: ev.clientY - y0, antesDe: suyos[lugar]?.id ?? null, mueve: lugar !== desde && lugar !== desde + 1 })
      }
      const suelta = (ev: globalThis.PointerEvent) => {
        // Al tomarlo lo pierde el ícono, que traía el dedo: ése no cuenta.
        if (ev.target !== boton) return
        boton.removeEventListener('pointermove', mueve)
        boton.removeEventListener('lostpointercapture', suelta)
        setVa((v) => {
          if (v?.mueve) queueMicrotask(() => {
            d.anota(mover(p.id, v.antesDe))
            momento('opcion')
          })
          return null
        })
      }
      alMantener(boton, e, () => {
        filas = [...(lista.current?.children ?? [])].map((f) => f.getBoundingClientRect())
        boton.addEventListener('pointermove', mueve)
        boton.addEventListener('lostpointercapture', suelta)
      })
    },
    onKeyDown: (e: KeyboardEvent) => {
      const n = suyos.indexOf(p)
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      if (e.key === 'ArrowUp' ? n === 0 : n === suyos.length - 1) return
      d.anota(mover(p.id, e.key === 'ArrowUp' ? suyos[n - 1]!.id : (suyos[n + 2]?.id ?? null)))
    },
  })
  return { lista, va, asa }
}

function Seccion({ c, suyos, vacia, elegido, alElegir, alQuitar, lote, d }: { c: { id: Categoria; nombre: string }; suyos: readonly Platillo[]; /** Se enseña aunque no tenga nada. */ vacia: boolean; elegido: string | null; alElegir: (id: string) => void; alQuitar: (c: { id: Categoria; nombre: string }) => void; lote: EnLote | null; d: Deshacer }) {
  const a = useAlmacen()
  const { lista, va, asa } = useAcomodar(suyos, d)
  if (!suyos.length && !vacia) return null
  return (
    <section data-categoria={c.id}>
      {MOTOR && !lote ? <CabeceraDeSeccion c={c} alQuitar={alQuitar} d={d} /> : <h3 className="a-grupo-cab a-etiqueta">{c.nombre}</h3>}
      {!suyos.length && <p className="a-etiqueta py-2">Todavía no tiene platillos</p>}
      <ul ref={lista}>
        {suyos.map((p) => {
          const foto = fotoDe(p.id)
          const nuevo = lote && !lote.fuera.has(p.id) ? (lote.nuevos.get(p.id) ?? p.precio) : p.precio
          const { conReceta, margen, alcanza } = cuentasDe(a, p, nuevo)
          const lleva = va?.id === p.id
          return (
            <li
              key={p.id}
              className="a-fila-carta"
              data-elegido={!lote && elegido === p.id ? '' : undefined}
              data-lleva={lleva ? '' : undefined}
              data-cae={va?.mueve && va.antesDe === p.id ? '' : undefined}
              style={vars({ '--dy': lleva ? `${va.dy}px` : undefined })}
            >
              {lote ? (
                <label className="a-asa cursor-pointer">
                  <input type="checkbox" aria-label={`Cambiar el precio de ${p.nombre}`} checked={!lote.fuera.has(p.id)} onChange={() => lote.alAlternar(p.id)} className="a-marca" />
                </label>
              ) : (
                <button type="button" aria-label={`Acomodar ${p.nombre}`} {...asa(p)} className="a-asa">
                  <Ico icon={DragDropVerticalIcon} size={18} />
                </button>
              )}
              <button type="button" onClick={() => (lote ? lote.alAlternar(p.id) : alElegir(p.id))} aria-current={!lote && elegido === p.id ? 'true' : undefined} className="press flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch text-left">
                <span aria-hidden className="a-fila-foto">{foto && <img src={foto.chica} alt="" width={480} height={360} loading="lazy" decoding="async" />}</span>
                <span className="min-w-0">
                  <span className={cx('block text-[0.9375rem] leading-snug font-medium sm:truncate', p.agotado && 'text-suave')}>{p.nombre}</span>
                  <span className="a-etiqueta block tabular-nums sm:truncate">
                    {!conReceta ? 'Sin receta' : margen === null ? 'Falta un costo' : <span className={cx(margen < DEJA_POCO && 'text-alerta')}>Deja {margen} %</span>}
                    {alcanza && !lote && ` · ${alcanza.platillos === 0 ? 'no alcanza' : `hay para ${alcanza.platillos}${kilos(p)}`}`}
                    {lote && !lote.fuera.has(p.id) && lasDemas(p)}
                  </span>
                </span>
              </button>
              {p.agotado && !lote && (
                <Estado tono="alerta" icono={Alert02Icon}>
                  <span className="max-sm:sr-only">Agotado</span>
                </Estado>
              )}
              {lote ? (
                <span className="shrink-0 text-right tabular-nums">
                  {nuevo !== p.precio && <s className="mr-2 text-[0.8125rem] text-suave">{enDinero(p.precio)}</s>}
                  <span className={cx('text-[1.125rem] font-light', nuevo === p.precio && 'text-suave')}>{enDinero(nuevo)}</span>
                </span>
              ) : (
                <PrecioEnFila p={p} d={d} />
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const PrecioEnFila = ({ p, d }: { p: Platillo; d: Deshacer }) => (
  <span className="shrink-0 text-[1.125rem] font-light tracking-[-0.02em] tabular-nums">
    <NumeroEnSuLugar valor={p.precio} etiqueta={`Precio de ${p.nombre}`} antes="$" decimales={2} alGuardar={(precio) => cambiarPrecio(p, precio, d)} />
    {p.peso && <span className="text-[0.8125rem] font-normal tracking-normal text-suave">{porCuanto(p)}</span>}
  </span>
)

export function ListaCarta({ carta, seccion, elegido, alElegir, lote, d }: { carta: readonly Platillo[]; /** De cuál es lo que se ve. `todas` enseña también las vacías; nula es una lista de otra cosa. */ seccion: Categoria | 'todas' | null; elegido: string | null; alElegir: (id: string) => void; lote: EnLote | null; d: Deshacer }) {
  const { llego } = useLoDeLaCarta()
  const [porQuitar, setPorQuitar] = useState<PorQuitar | null>(null)
  return (
    <div className="mt-3 grid grid-cols-1 gap-4">
      {CATEGORIAS.map((c) => (
        <Seccion key={c.id} c={c} suyos={carta.filter((p) => p.categoria === c.id)} vacia={MOTOR && !lote && (seccion === 'todas' || seccion === c.id)} elegido={elegido} alElegir={alElegir} alQuitar={(x) => quitarSeccion(x, d, { alPreguntar: setPorQuitar })} lote={lote} d={d} />
      ))}
      {MOTOR && llego && !lote && seccion === 'todas' && <OtraSeccion d={d} alPreguntar={setPorQuitar} />}
      {MOTOR && <QuitarSeccion cual={porQuitar} alCerrar={() => setPorQuitar(null)} d={d} />}
    </div>
  )
}
