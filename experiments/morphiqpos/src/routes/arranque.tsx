import { ArrowLeft01Icon, ArrowRight01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { GlassTabs } from '@/components/liquid-glass'
import { cuantoFalta, diceDe, faltanEnLaMaqueta, hecho, NOMBRE_PASO, PASOS_ARRANQUE, resuelto, sigue, type Arranque, type PasoArranque } from '~/data/arranque'
import { momento } from '~/momentos'
import { comoVa, empiezaDeCero, regresa, salta, useArranque } from '~/site/arranque'
import { Enlace, navegar } from '~/site/router'
import { cx, Ico, useMedia } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { MaquetaDelArranque } from '~/ui/maqueta-arranque'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { PasoCarta } from './piezas/arranque-carta'
import { PasoGente, PasoMesas, PasoNegocio } from './piezas/arranque-pasos'
import { ARRIBA, LLEGO, PasoPractica, usePractica } from './piezas/arranque-practica'

// PRIMER ARRANQUE (P30). Un restaurante vacío que se va llenando: se contesta un paso y sus cosas caen en su lugar. Se entra a
// cualquier paso, se deja para después y se sigue otro día. Termina con una venta de práctica que no deja rastro.

/** Lo que dice el botón que lleva a cada paso. */
const IR_A: Record<PasoArranque, string> = { negocio: 'Ponerle nombre', carta: 'Seguir con la carta', mesas: 'Seguir con las mesas', gente: 'Seguir con la gente', practica: 'Hacer una venta de práctica' }
/** Lo que falta en cada uno, dicho en su botón. */
const FALTA: Record<PasoArranque, string> = { negocio: 'Escribe el nombre', carta: 'Elige qué vendes', mesas: 'Di cuántas mesas', gente: 'Agrega a alguien', practica: '' }

type Toque = { que: string; antes: Arranque; bien: boolean }
export type Cambia = (que: string, haz: () => boolean) => void

export default function PrimerArranque() {
  const a = useArranque()
  const [paso, setPaso] = useState<PasoArranque>(() => sigue(comoVa()))
  const [toque, setToque] = useState<Toque | null>(null)
  const practica = usePractica()
  const enPractica = paso === 'practica' && !a.practico
  const tarjeta = useRef<HTMLDivElement>(null)
  const llegoCon = useRef(paso)

  // Al pasar al siguiente, el foco entra a su tarjeta: con el teclado y con lector se sigue de corrido.
  useEffect(() => {
    if (llegoCon.current === paso) return
    llegoCon.current = paso
    tarjeta.current?.focus({ preventScroll: true })
  }, [paso])

  const cambia: Cambia = (que, haz) => {
    const antes = comoVa()
    const bien = haz()
    setToque((t) => ({ que, antes: t?.que === que && t.bien ? t.antes : antes, bien }))
    if (!bien) momento('error')
  }
  const guardado = (que: string): ReactNode =>
    toque?.que === que && (
      <span className="pq-guardado">
        {toque.bien ? <span>Guardado</span> : <b role="alert">No se guardó</b>}
        <button
          type="button"
          onClick={() => {
            momento('deshacer')
            regresa(toque.antes)
            setToque(null)
          }}
        >
          Deshacer
        </button>
      </span>
    )
  const ir = (p: PasoArranque) => {
    momento('opcion')
    setToque(null)
    setPaso(p)
  }
  /** Lo que sigue después de éste: lo primero que falte más adelante; si no, lo que quedó atrás. */
  const siguiente = (() => {
    const desde = PASOS_ARRANQUE.indexOf(paso)
    return [...PASOS_ARRANQUE.slice(desde + 1), ...PASOS_ARRANQUE.slice(0, desde)].find((p) => !resuelto(a, p)) ?? 'practica'
  })()
  const cuerpo: Record<PasoArranque, () => ReactNode> = {
    negocio: () => <PasoNegocio a={a} cambia={cambia} guardado={guardado} alSeguir={() => hecho(a, 'negocio') && ir(siguiente)} />,
    carta: () => <PasoCarta a={a} cambia={cambia} guardado={guardado} />,
    mesas: () => <PasoMesas a={a} cambia={cambia} guardado={guardado} />,
    gente: () => <PasoGente a={a} cambia={cambia} guardado={guardado} />,
    practica: () => <PasoPractica a={a} {...practica} alIrACarta={() => ir('carta')} />,
  }

  return (
    <div className="pq pa">
      <Suelta i={0} className="pq-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>Abre tu restaurante</h1>
        <p className="pa-falta" role="status">
          {cuantoFalta(a)}
        </p>
        <Pasos a={a} paso={paso} alElegir={ir} />
      </Suelta>
      <MaquetaDelArranque
        nombre={a.nombre}
        mesas={a.mesas ?? 0}
        faltan={faltanEnLaMaqueta(a, enPractica && hecho(a, 'carta') ? LLEGO[practica.va] : [])}
        arriba={enPractica && hecho(a, 'carta') ? ARRIBA[practica.va] : null}
      />
      <div className="pq-lado">
        <Tarjeta i={1} className="pq-panel pa-panel">
          <div ref={tarjeta} key={paso} tabIndex={-1} role="group" aria-label={NOMBRE_PASO[paso]} className="pq-dentro pa-dentro">
            {cuerpo[paso]()}
          </div>
          {paso !== 'practica' && (
            <div className="pa-pie">
              {!hecho(a, paso) && (
                <button
                  type="button"
                  className="pa-luego"
                  onClick={() => {
                    salta(paso)
                    ir(siguiente)
                  }}
                >
                  Después
                </button>
              )}
              <Boton icono={ArrowRight01Icon} aria-disabled={!hecho(a, paso)} onClick={() => hecho(a, paso) && ir(siguiente)} data-sonido="ninguno">
                {hecho(a, paso) ? IR_A[siguiente] : FALTA[paso]}
              </Boton>
            </div>
          )}
          {paso === 'practica' && a.practico && (
            <div className="pa-pie">
              <button
                type="button"
                className="pa-luego"
                onClick={() => {
                  practica.otra()
                  cambia('cero', empiezaDeCero)
                  setPaso('negocio')
                }}
              >
                Empezar de cero
              </button>
              <Boton icono={ArrowRight01Icon} onClick={() => navegar('cajas')}>
                Abrir el turno
              </Boton>
            </div>
          )}
        </Tarjeta>
      </div>
    </div>
  )
}

/** Los pasos, con la lente de vidrio que viaja al que se toca: apilados junto al local; en fila, en el teléfono. */
function Pasos({ a, paso, alElegir }: { a: Arranque; paso: PasoArranque; alElegir: (p: PasoArranque) => void }) {
  const enFila = useMedia('(max-width: 1023px), (orientation: portrait)')
  // En un teléfono angosto los pasos corren de lado: el que va siempre se ve.
  const fila = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const [f, va] = [fila.current, fila.current?.querySelector<HTMLElement>('[aria-checked="true"]')]
    if (f && va) f.scrollLeft = va.offsetLeft - (f.clientWidth - va.offsetWidth) / 2
  }, [paso])
  return (
    <div ref={fila} className="pa-pasos">
      <GlassTabs<PasoArranque>
        key={enFila ? 'fila' : 'pila'}
        aria-label="Pasos"
        orientation={enFila ? 'horizontal' : 'vertical'}
        highlightClassName="pa-lente"
        value={paso}
        onValueChange={(p) => p !== paso && alElegir(p)}
        options={PASOS_ARRANQUE.map((p) => {
          const listo = hecho(a, p)
          return {
            value: p,
            label: (
              <span className={cx('pa-uno', listo && 'pa-listo')}>
                <b>{NOMBRE_PASO[p]}</b>
                <small>{diceDe(a, p)}</small>
                {listo && <Ico icon={Tick02Icon} size={18} stroke={2} />}
                {listo && <span className="sr-only">listo</span>}
              </span>
            ),
          }
        })}
      />
    </div>
  )
}
