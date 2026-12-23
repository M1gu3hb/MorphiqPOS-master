import { useEffect, useRef, useState } from 'react'

import { vars } from './base'
import { Abre, Casa, datosDe, EstaMesa, Lupa, Mas, Quienes, SinCarta, type DeCarta } from './de-carta'
import { FotoDe } from './foto'

// CARTA IMPRESA. Una sección por página, como la carta de mano: se pasan de lado, y los nombres de junto son la anterior y la
// siguiente. El precio va al final de su línea de puntos.

export default function CartaImpresa({ foto, estilo, secciones, alFundir, alAbrir, alSumar, alBuscar }: DeCarta) {
  const hojas = useRef<HTMLDivElement>(null)
  const [aqui, setAqui] = useState(0)
  const mide = () => {
    const h = hojas.current
    if (h?.clientWidth) setAqui(Math.round(h.scrollLeft / h.clientWidth))
  }
  // Las páginas no se empalman: el color es el de la que se está viendo.
  useEffect(() => alFundir(secciones.map((_, k) => (k <= aqui ? 0 : Infinity))), [aqui, secciones, estilo])
  const pasa = (i: number) => {
    const h = hojas.current!
    h.scrollTo({ left: i * h.clientWidth, behavior: 'smooth' })
    // Quien va con teclado o lector sigue en la página a la que llegó.
    h.querySelectorAll<HTMLElement>('.i-hoja h2')[i]?.focus({ preventScroll: true })
  }
  const alLado = (i: number, dice: string) => (
    <span>
      {secciones[i] && (
        <button type="button" onClick={() => pasa(i)} aria-label={`${secciones[i].nombre}, página ${dice}`}>
          {secciones[i].nombre}
        </button>
      )}
    </span>
  )
  return (
    <div className="i-carta">
      <header className="i-cabeza">
        <EstaMesa foto={foto} />
        <Casa negocio={foto.negocio} estilo={estilo} />
        {estilo.ve.buscar ? <Lupa alBuscar={alBuscar} /> : <span />}
      </header>
      {estilo.portada && <img className="i-portada" src={estilo.portada} alt="" />}
      {estilo.saludo && <p className="i-saludo">{estilo.saludo}</p>}
      <SinCarta foto={foto} secciones={secciones} />
      {!foto.trayendo && (
        <main className="i-hojas" ref={hojas} onScroll={mide}>
          {secciones.map((s, i) => (
            <section key={s.id} className="i-hoja" style={vars({ '--n': s.platillos.length })} data-categoria={s.id} aria-label={s.nombre}>
              <div className="i-titulo">
                {alLado(i - 1, 'anterior')}
                <h2 tabIndex={-1}>{s.nombre}</h2>
                {alLado(i + 1, 'siguiente')}
              </div>
              {s.platillos.map((p) => {
                const d = datosDe(p, { foto, estilo })
                return (
                  <article key={p.id} className="i-platillo" data-agotado={p.agotado ? '' : undefined} data-foto={d.foto ? '' : undefined}>
                    {d.foto && <FotoDe foto={d.foto} tallas="4rem" className="i-foto" />}
                    <Abre p={p} d={d} alAbrir={alAbrir} />
                    <div className="i-linea">
                      <h3>{p.nombre}</h3>
                      <i aria-hidden />
                      {d.precio && <span className="p-num">{d.precio}</span>}
                    </div>
                    <div className="i-abajo">
                      <p>
                        {p.agotado ? 'Se acabó por hoy' : d.nota}
                        {d.popular && !p.agotado && <em>Lo más pedido</em>}
                        {d.marcas.length > 0 && !p.agotado && <em>{d.marcas.join(' · ')}</em>}
                      </p>
                      <Quienes gente={d.quienes} talla={26} />
                      {d.seSuma && <Mas p={p} mios={d.mios} alSumar={alSumar} />}
                    </div>
                  </article>
                )
              })}
            </section>
          ))}
        </main>
      )}
    </div>
  )
}
