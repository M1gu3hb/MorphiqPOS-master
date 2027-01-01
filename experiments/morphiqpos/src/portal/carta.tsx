import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Casa, EstaMesa, Lupa, Renglon, SinCarta, type DeCarta } from './de-carta'

// La carta de corrido. Los nombres de las secciones son el título y a la vez la navegación: la que se está viendo va grande
// y las que siguen asoman a su derecha. Al bajar, la tira corre a la siguiente y el fondo se funde a su color.

const suave = (t: number) => t * t * (3 - 2 * t)
/** Cuántos pixeles antes empieza a llegar el nombre de la sección siguiente. */
const FUNDE = 150

export function CartaCorrida({ foto, estilo, secciones, alFundir, alAbrir, alSumar, alBuscar }: DeCarta) {
  const rollo = useRef<HTMLDivElement>(null)
  const tope = useRef<HTMLDivElement>(null)
  const caja = useRef<HTMLElement>(null)
  const tira = useRef<HTMLDivElement>(null)
  const [activa, setActiva] = useState(0)

  const mide = () => {
    const [r, a, t] = [rollo.current, tope.current, tira.current]
    if (!r || !a || !t) return
    // La cabeza se recoge al bajar y se queda sólo el nombre de la sección.
    const nombres = caja.current!.offsetHeight
    const cabeza = a.offsetHeight - nombres
    const sube = Math.max(0, Math.min(r.scrollTop, cabeza - 8))
    a.style.setProperty('--sube', `${-sube}px`)
    a.style.setProperty('--cabeza', String(1 - Math.min(1, sube / (cabeza * 0.6))))
    r.style.setProperty('--alto', `${a.offsetHeight}px`)
    r.style.setProperty('--corte', `${a.offsetHeight - sube}px`)
    const partes = [...r.querySelectorAll<HTMLElement>('.p-seccion')]
    const botones = [...t.querySelectorAll<HTMLElement>('button')]
    if (!partes.length || !botones.length) return
    const linea = r.scrollTop + nombres + 60
    const i = partes.reduce((va, s, k) => (s.offsetTop <= linea ? k : va), 0)
    const sigue = partes[i + 1]
    const v = sigue ? suave(Math.max(0, Math.min(1, 1 - (sigue.offsetTop - linea) / FUNDE))) : 0
    const x = botones[i].offsetLeft + (sigue ? (botones[i + 1].offsetLeft - botones[i].offsetLeft) * v : 0)
    t.style.setProperty('--x', `${botones[0].offsetLeft - x}px`)
    botones.forEach((b, n) => b.style.setProperty('--ve', String(n === i ? 1 - v : n === i + 1 ? v : 0)))
    alFundir(partes.map((s) => s.offsetTop - r.scrollTop))
    setActiva(v > 0.5 ? i + 1 : i)
  }
  // Lo que cambia el alto de la cabeza o de la lista: se vuelve a medir antes de pintar.
  useLayoutEffect(mide, [secciones, estilo, foto.trayendo])
  useEffect(() => {
    void document.fonts?.ready.then(mide)
    const m = new ResizeObserver(mide)
    if (rollo.current) m.observe(rollo.current)
    // Un nombre que llega después y ocupa otro renglón hace crecer la cabeza: lo de abajo baja con ella.
    if (tope.current) m.observe(tope.current)
    return () => m.disconnect()
  }, [])

  const va = (i: number, behavior: ScrollBehavior = 'smooth') => {
    const s = rollo.current!.querySelectorAll<HTMLElement>('.p-seccion')[i]
    rollo.current!.scrollTo({ top: i === 0 ? 0 : s.offsetTop - caja.current!.offsetHeight + 18, behavior })
  }

  return (
    <>
      <div className="p-tope" ref={tope}>
        {estilo.portada && <img className="p-portada" src={estilo.portada} alt="" onLoad={mide} />}
        <header className="p-cabeza">
          <span>
            <Casa negocio={foto.negocio} estilo={estilo} />
            <small>{foto.negocio.lugar}</small>
          </span>
          <EstaMesa foto={foto} />
        </header>
        {estilo.saludo && <p className="p-bienvenida">{estilo.saludo}</p>}
        <nav className="p-tira-caja" ref={caja} aria-label="Secciones de la carta">
          {/* Al llegar con el teclado a un nombre que no se ve, la tira no se arrastra sola: se va a esa sección. */}
          <div className="p-tira-vista" onScroll={(e) => (e.currentTarget.scrollLeft = 0)}>
            <div className="p-tira" ref={tira}>
              {secciones.map((s, i) => (
                <button key={s.id} type="button" aria-current={i === activa ? 'true' : undefined} onClick={() => va(i)} onFocus={(e) => e.currentTarget.matches(':focus-visible') && va(i, 'instant')}>
                  {s.nombre}
                </button>
              ))}
            </div>
          </div>
          {estilo.ve.buscar && <Lupa alBuscar={alBuscar} />}
        </nav>
      </div>
      <main className="p-rollo" ref={rollo} onScroll={mide}>
        <SinCarta foto={foto} secciones={secciones} />
        {!foto.trayendo &&
          secciones.map((s) => (
            <section key={s.id} className="p-seccion" data-categoria={s.id} aria-label={s.nombre}>
              {s.platillos.map((p, k) => (
                <Renglon key={p.id} p={p} primero={k === 0} foto={foto} estilo={estilo} alAbrir={alAbrir} alSumar={alSumar} />
              ))}
            </section>
          ))}
      </main>
    </>
  )
}
