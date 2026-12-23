import { Search01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef } from 'react'

import { Ico } from './base'
import { Abre, Casa, datosDe, EstaMesa, Mas, Quienes, SinCarta, type DeCarta } from './de-carta'
import { FotoDe } from './foto'
import { useSecciones } from './secciones'

// DE BARRA. Para pedir rápido de una carta larga: las secciones siempre a la vista a un costado, un renglón por platillo y el
// botón de sumar del tamaño del pulgar.

export default function CartaBarra({ foto, estilo, secciones, alFundir, alAbrir, alSumar, alBuscar }: DeCarta) {
  const riel = useRef<HTMLElement>(null)
  const { rollo, aqui, mide, va } = useSecciones({ secciones, alFundir, linea: 0.08, depende: [estilo, foto.trayendo] })
  useEffect(() => {
    const [r, b] = [riel.current, riel.current?.children[aqui] as HTMLElement | undefined]
    if (r && b) r.scrollTo({ top: b.offsetTop - (r.clientHeight - b.offsetHeight) / 2, behavior: 'smooth' })
  }, [aqui])
  return (
    <div className="b-carta">
      <header className="b-cabeza">
        {estilo.portada && <img className="b-portada" src={estilo.portada} alt="" />}
        <div className="b-banda">
          <Casa negocio={foto.negocio} estilo={estilo} />
          <EstaMesa foto={foto} />
          {estilo.saludo && <p>{estilo.saludo}</p>}
          {estilo.ve.buscar && (
            <button type="button" className="b-buscar" onClick={alBuscar}>
              <Ico icon={Search01Icon} size={19} />
              <span>Buscar en la carta</span>
            </button>
          )}
        </div>
      </header>
      <SinCarta foto={foto} secciones={secciones} />
      {!foto.trayendo && (
        <div className="b-cuerpo">
          <nav className="b-riel" ref={riel} aria-label="Secciones de la carta">
            {secciones.map((s, i) => (
              <button key={s.id} type="button" data-categoria={s.id} aria-current={i === aqui ? 'true' : undefined} onClick={() => va(i)}>
                {s.nombre}
              </button>
            ))}
          </nav>
          <main className="b-rollo" ref={rollo} onScroll={mide}>
            {secciones.map((s) => (
              <section key={s.id} className="b-seccion" data-seccion="" data-categoria={s.id} aria-label={s.nombre}>
                <h2>{s.nombre}</h2>
                {s.platillos.map((p) => {
                  const d = datosDe(p, { foto, estilo })
                  const dice = p.agotado ? 'Se acabó por hoy' : [d.popular && 'Lo más pedido', ...d.marcas].filter(Boolean).join(' · ')
                  return (
                    <article key={p.id} className="b-platillo" data-agotado={p.agotado ? '' : undefined}>
                      <Abre p={p} d={d} alAbrir={alAbrir} />
                      {d.foto && <FotoDe foto={d.foto} tallas="4rem" className="b-foto" />}
                      <div className="b-dice">
                        <h3>{p.nombre}</h3>
                        {d.nota && <p>{d.nota}</p>}
                        <p>
                          {d.precio && <b className="p-num">{d.precio}</b>}
                          {dice && <span>{dice}</span>}
                        </p>
                      </div>
                      <Quienes gente={d.quienes} talla={24} />
                      {d.seSuma && <Mas p={p} mios={d.mios} alSumar={alSumar} />}
                    </article>
                  )
                })}
              </section>
            ))}
          </main>
        </div>
      )}
    </div>
  )
}
