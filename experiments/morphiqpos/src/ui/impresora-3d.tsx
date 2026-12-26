import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import impresora58 from '~/imagenes/impresora-58.webp'
import impresora80 from '~/imagenes/impresora-80.webp'
import { momento } from '~/momentos'

import { Cambia, useSeccion } from './cambia'
import type { ControlImpresora, Papel } from './impresora'

// La impresora con su papel afuera. La figura ya viene dibujada (una por rollo) y el papel es el de verdad, asomando por
// la ranura. Sigue a `useImpresora` sin adelantarse: al mandar la prueba se llevan el papel que estaba, sale el nuevo a
// paso de impresora y, si algo falla, su luz cambia y el papel vuelve a quedar a la vista. Al elegir otro papel (`cual`) pasa
// lo mismo en corto: corta el que estaba y sale el otro. Si el nuevo es más corto, la impresora llega a su lugar, no brinca.

type Vista = 'quieta' | 'arrancada' | 'sale'
/** Lo que tarda en salir cuando la impresora sólo avisa al terminar (la de la app). */
const SIN_AVISO = 900

export function Impresora3D({ control, rollo, cual, children }: { control: ControlImpresora; rollo: Papel; /** Qué papel tiene puesto. */ cual: string; children: ReactNode }) {
  const { fase, trabajo, intento, vistaTermino } = control
  const [vista, setVista] = useState<Vista>('quieta')
  const [ms, setMs] = useState(SIN_AVISO)
  const empezo = useRef(0)
  const hoja = useRef<HTMLDivElement>(null)
  const escena = useRef<HTMLDivElement>(null)
  useSeccion(escena)
  const termino = useRef(vistaTermino)
  termino.current = vistaTermino

  useEffect(() => {
    if (fase === 'enviando') {
      empezo.current = 0
      setVista('arrancada')
      return
    }
    if (fase === 'imprimiendo') {
      empezo.current = performance.now()
      setMs(trabajo?.ms ?? SIN_AVISO)
      setVista('sale')
      momento('ticket', { desde: hoja.current })
      return
    }
    if (fase === 'fallo') {
      setVista('quieta')
      momento('error', { desde: hoja.current })
      termino.current()
      return
    }
    if (fase !== 'impreso') return
    // Confirmó: el papel termina de salir antes de darlo por impreso.
    let falta = SIN_AVISO
    if (empezo.current) falta = Math.max(0, empezo.current + (trabajo?.ms ?? 0) - performance.now())
    else {
      setMs(SIN_AVISO)
      setVista('sale')
    }
    const reloj = window.setTimeout(() => {
      setVista('quieta')
      termino.current()
    }, falta)
    return () => window.clearTimeout(reloj)
  }, [fase, trabajo, intento])

  return (
    <div ref={escena} className="tk-escena" data-fase={fase} data-vista={vista} style={{ '--ms': `${ms}ms` } as CSSProperties}>
      <div className="tk-ventana">
        <div ref={hoja} key={vista === 'sale' ? `${trabajo?.id}-${intento}` : 'papel'} className="tk-papel s-recibo-sombra">
          <Cambia key={cual} como="papel">
            {children}
          </Cambia>
        </div>
      </div>
      <span className="tk-suelo" aria-hidden />
      <span className="tk-figura" aria-hidden>
        <img src={impresora80} alt="" width={1038} height={605} data-ve={rollo === '80' ? '' : undefined} />
        <img src={impresora58} alt="" width={1038} height={605} data-ve={rollo === '58' ? '' : undefined} />
        <i className="tk-luz" />
      </span>
    </div>
  )
}
