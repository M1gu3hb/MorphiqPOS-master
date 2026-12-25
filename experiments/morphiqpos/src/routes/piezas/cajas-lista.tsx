import { Add01Icon, ArrowRight01Icon, Delete02Icon, DragDropVerticalIcon } from '@hugeicons/core-free-icons'
import { useRef, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'

import { enDinero } from '~/data/restaurante'
import { COLORES_DE_CAJA, nombreRepetido, type CajaViva } from '~/site/reglas-caja'
import { Ico, teclasRadio, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Tarjeta } from '~/ui/tarjeta'

import { Enlazado } from './cajas-cifra'
import { enPesos, type Estado } from './cajas-estado'
import { useOrden } from './cajas-orden'

// CUÁLES CAJAS HAY. Se toca una y ahí mismo se le cambia el nombre y el color, o se quita. Los puntitos la cambian de lugar:
// es el mismo orden en «Abrir caja».

const LETRAS = 40
const deColor = (color: string) => ({ '--caja': color }) as CSSProperties
/** Cómo se dice cada color, en el orden de COLORES_DE_CAJA. */
const NOMBRES = ['Verde', 'Naranja', 'Amarillo', 'Azul', 'Rosa', 'Morado', 'Celeste', 'Olivo'] as const
const Cajita = ({ color }: { color: string }) => <i aria-hidden className="ac-cajita" style={deColor(color)} />

function Nombre({ c, e, mal }: { c: CajaViva; e: Estado; mal: boolean }) {
  const { al, nombre, nota } = e
  return (
    <input
      // Con cada intento que no sirve, vuelve a temblar.
      data-tiembla={nota?.tipo === 'no' && nota.en === 'nombre' ? nota.vez % 2 : undefined}
      className="cj-nombre"
      aria-label="Nombre de la caja"
      aria-invalid={mal || undefined}
      aria-describedby={mal ? `cj-no-${c.id}` : undefined}
      value={nombre ?? c.nombre}
      maxLength={LETRAS}
      autoComplete="off"
      autoCapitalize="sentences"
      spellCheck={false}
      enterKeyHint="done"
      onChange={(x) => al.escribirNombre(x.target.value)}
      onBlur={al.dejarNombre}
      onKeyDown={(x) => {
        const [entra, sale] = [x.key === 'Enter' && !x.nativeEvent.isComposing, x.key === 'Escape']
        if (!entra && !sale) return
        x.preventDefault()
        x.stopPropagation()
        // De una vez: al irse el foco, el campo ya no trae lo escrito y no lo guarda otra vez.
        let queda = false
        flushSync(() => {
          if (sale) al.olvidarNombre()
          else queda = !al.guardarNombre()
        })
        if (queda) return
        // Lo que sigue es su color; en el teléfono, así también se guarda el teclado.
        x.currentTarget.closest('li')?.querySelector<HTMLElement>('.cj-colores [tabindex="0"]')?.focus({ preventScroll: true })
      }}
    />
  )
}

function Colores({ c, e }: { c: CajaViva; e: Estado }) {
  const puesto = COLORES_DE_CAJA.findIndex((k) => k === c.color.toLowerCase())
  return (
    <span className="cj-colores" role="radiogroup" aria-label={`Color de ${c.nombre}`}>
      {COLORES_DE_CAJA.map((k, i) => (
        <button key={k} type="button" role="radio" aria-checked={i === puesto} aria-label={NOMBRES[i]} tabIndex={i === Math.max(0, puesto) ? 0 : -1} style={{ ...deColor(k), ...vars({ '--i': i }) }} onKeyDown={teclasRadio} onClick={() => e.al.pintar(c, k)} />
      ))}
    </span>
  )
}

function Renglon({ c, i, e, orden }: { c: CajaViva; i: number; e: Estado; orden: ReturnType<typeof useOrden> }) {
  const { al, sola, nota, nombre } = e
  const elegida = e.suya?.id === c.id
  const no = nota?.tipo === 'no' && (nota.en === 'nombre' || nota.en === 'quitar') && nota.de === c.id ? nota : undefined
  // Mientras se escribe sólo se dice si ya hay otra igual: vacío es que apenas va a empezar.
  const repetido = elegida && nombre?.trim() ? nombreRepetido(c.id, nombre) : null
  const deNombre = repetido ?? (no?.en === 'nombre' ? no.porque : null)
  const porque = deNombre ?? no?.porque
  return (
    <li data-caja={c.id} data-elegida={elegida ? '' : undefined} {...orden.lugar(c.id, i)}>
      {elegida ? (
        <>
          <span className="cj-suya">
            <Cajita color={c.color} />
          </span>
          <Nombre c={c} e={e} mal={deNombre !== null && nombre !== null} />
          {!sola && (
            <button type="button" className="cj-quitar" aria-label={`Quitar ${c.nombre}`} data-sonido="ninguno" onClick={() => al.quitar(c)}>
              <Ico icon={Delete02Icon} size={19} />
            </button>
          )}
        </>
      ) : (
        <button type="button" className="cj-fila" onClick={(x) => al.elegir(c.id, x.detail === 0)}>
          <Cajita color={c.color} />
          <strong translate="no">{c.nombre}</strong>
          {c.montoCentavos !== undefined && !sola && <span>{enDinero(enPesos(c.montoCentavos))}</span>}
        </button>
      )}
      {!sola && (
        <button type="button" className="cj-asa" aria-label={`Mover ${c.nombre}`} aria-keyshortcuts="ArrowUp ArrowDown" data-sonido="ninguno" {...orden.asa(c, i)}>
          <Ico icon={DragDropVerticalIcon} size={18} stroke={2} />
        </button>
      )}
      {porque && (
        <small id={`cj-no-${c.id}`} role="alert">
          {porque}
        </small>
      )}
      {/* El motivo de un nombre ocupa el lugar de los colores: la lista no se mueve. */}
      {elegida && deNombre === null && <Colores c={c} e={e} />}
    </li>
  )
}

export function Lista({ e }: { e: Estado }) {
  const { cajas, suya, sola, llenas, nota, al } = e
  const lista = useRef<HTMLUListElement>(null)
  const orden = useOrden(lista, cajas, al.mover)
  return (
    <div className="ac-lista-hueco cj-abajo">
      <Tarjeta i={2} className="cj-lista">
        <ul ref={lista} aria-label="Cajas del negocio" data-ordenando={orden.ordenando ? '' : undefined}>
          {!sola && (
            <li data-elegida={suya ? undefined : ''} className="cj-todas">
              <button type="button" className="cj-fila" aria-pressed={!suya} onClick={() => al.elegir(null)}>
                <i aria-hidden className="cj-tiras">
                  {cajas.map((c) => (
                    <b key={c.id} style={{ background: c.color }} />
                  ))}
                </i>
                <strong>Todas</strong>
                {suya && <span>{enDinero(enPesos(e.montoCentavos))}</span>}
              </button>
            </li>
          )}
          {cajas.map((c, i) => (
            <Renglon key={c.id} c={c} i={i} e={e} orden={orden} />
          ))}
          {nota?.tipo === 'quitada' && (
            <li className="cj-quitada">
              <span>Se quitó {nota.nombre}</span>
              {nota.quedaron && <b>{nota.quedaron}</b>}
              <Enlazado alTocar={al.deshacer}>Deshacer</Enlazado>
            </li>
          )}
        </ul>
      </Tarjeta>
      <div className="cj-pies">
        {llenas ? (
          <p className="cj-tope" tabIndex={-1}>Caben hasta cuatro</p>
        ) : (
          <Boton antes={Add01Icon} data-sonido="ninguno" onClick={al.anadir}>
            Añadir caja
          </Boton>
        )}
        <button type="button" className="cj-mas" onClick={() => al.ir('retiros')}>
          Retiros y corte
          <Ico icon={ArrowRight01Icon} size={18} />
        </button>
      </div>
    </div>
  )
}
