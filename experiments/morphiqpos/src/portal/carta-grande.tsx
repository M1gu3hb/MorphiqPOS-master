import { useEffect, useRef } from 'react'

import { Abre, Casa, datosDe, EstaMesa, Lupa, Mas, Quienes, SinCarta, type DeCarta, type Seccion } from './de-carta'
import { FotoDe } from './foto'
import { Plato } from './piezas'
import { useSecciones } from './secciones'

// EN GRANDE. Un platillo por pantalla. Con foto, la foto manda; sin foto, el nombre ocupa su lugar con el color de su sección:
// un platillo sin foto nunca se ve como uno al que le falta algo.

/** Entre más largo el nombre, más chica su letra: siempre cabe completo. */
const largoDe = (nombre: string) => (nombre.length > 40 ? 'mucho' : nombre.length > 24 ? '' : undefined)

function Lamina({ p, s, saludo, primera, ...c }: { p: Seccion['platillos'][number]; s: Seccion; saludo?: string; primera: boolean } & Pick<DeCarta, 'foto' | 'estilo' | 'alAbrir' | 'alSumar'>) {
  const d = datosDe(p, c)
  const dice = p.agotado ? 'Se acabó por hoy' : [d.popular && 'Lo más pedido', ...d.marcas].filter(Boolean).join(' · ')
  return (
    <article className="g-lamina" data-foto={d.foto ? '' : undefined} data-agotado={p.agotado ? '' : undefined} data-largo={largoDe(p.nombre)}>
      <div className="g-cuadro">
        {d.foto ? <FotoDe foto={d.foto} tallas="(max-width: 560px) 94vw, 31rem" luego={!primera} /> : <Plato cat={s.id} estado="listo" className="g-plato" />}
        {saludo && <p className="g-saludo">{saludo}</p>}
      </div>
      <div className="g-dice">
        <h3>{p.nombre}</h3>
        {d.nota && <p>{d.nota}</p>}
        {dice && <p className="p-marcas">{dice}</p>}
      </div>
      <Abre p={p} d={d} alAbrir={c.alAbrir} />
      <div className="g-pie">
        {d.precio && <span className="p-precio">{d.precio}</span>}
        <Quienes gente={d.quienes} talla={30} />
        {d.seSuma && (
          <Mas p={p} mios={d.mios} alSumar={c.alSumar}>
            Sumar
          </Mas>
        )}
      </div>
    </article>
  )
}

export default function CartaGrande({ foto, estilo, secciones, alFundir, alAbrir, alSumar, alBuscar }: DeCarta) {
  const tira = useRef<HTMLElement>(null)
  const { rollo, aqui, mide, va } = useSecciones({ secciones, alFundir, linea: 0.5, depende: [estilo, foto.trayendo] })
  useEffect(() => {
    const [t, b] = [tira.current, tira.current?.children[aqui] as HTMLElement | undefined]
    if (t && b) t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' })
  }, [aqui])
  return (
    <div className="g-carta">
      <header className="g-cabeza">
        <Casa negocio={foto.negocio} estilo={estilo} />
        <EstaMesa foto={foto} />
        {estilo.ve.buscar && <Lupa alBuscar={alBuscar} />}
      </header>
      <nav className="g-tira" ref={tira} aria-label="Secciones de la carta">
        {secciones.map((s, i) => (
          <button key={s.id} type="button" aria-current={i === aqui ? 'true' : undefined} onClick={() => va(i)}>
            {s.nombre}
          </button>
        ))}
      </nav>
      <SinCarta foto={foto} secciones={secciones} />
      {!foto.trayendo && (
        <main className="g-rollo" ref={rollo} onScroll={mide}>
          {estilo.portada && (
            <article className="g-lamina g-portada" data-foto="">
              <div className="g-cuadro">
                <img src={estilo.portada} alt="" />
              </div>
              <div className="g-dice">
                <p className="g-casa" translate="no">{foto.negocio.nombre}</p>
                {estilo.saludo && <p>{estilo.saludo}</p>}
              </div>
            </article>
          )}
          {secciones.map((s, i) => (
            <section key={s.id} className="g-seccion" data-seccion="" data-categoria={s.id} aria-label={s.nombre}>
              {s.platillos.map((p, k) => (
                <Lamina key={p.id} p={p} s={s} primera={i === 0 && k === 0} saludo={i === 0 && k === 0 && !estilo.portada ? estilo.saludo : undefined} foto={foto} estilo={estilo} alAbrir={alAbrir} alSumar={alSumar} />
              ))}
            </section>
          ))}
        </main>
      )}
    </div>
  )
}
