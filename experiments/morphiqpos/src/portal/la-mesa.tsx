import { ChefHatIcon, Dish01Icon, MinusSignIcon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'

import { Boton, Ico } from './base'
import { pesos, piezas, porPedir, suma } from './datos/cuenta'
import { TOPE } from './datos/esquema'
import type { Foto, LineaVista, Persona } from './datos/tipos'
import type { Estilo } from './estilos'
import { MesaViva, Quien } from './piezas'
import { Recorrido } from './recorrido'
import { elMesero, enQueVa, loQueCambio, platillos } from './textos'
import { Vista } from './vista'

// La mesa entera: quién está, qué pidió cada quien y en qué va. El dibujo es el mismo que ve el mesero en su mapa.

type DeMesa = { foto: Foto; estilo: Estilo; /** El último «Pedir» no salió. */ fallo: boolean; dicho: string | null; alCerrar: () => void; alPedir: () => void; alQuitar: (l: LineaVista) => void; alNombrar: (nombre: string) => void }

export function LaMesa({ foto, estilo, fallo, dicho, alCerrar, alPedir, alQuitar, alNombrar }: DeMesa) {
  const { mesa, lineas, puede } = foto
  const juntando = porPedir(lineas)
  const pedidas = lineas.filter((l) => l.ronda)
  const n = piezas(juntando)
  // Lo mío primero; los demás, como se fueron sentando.
  const gente = [...foto.gente].sort((a, b) => Number(b.id === foto.yo) - Number(a.id === foto.yo))
  const pide = puede.pide && n > 0
  return (
    <Vista
      cual="mesa"
      titulo={mesa.nombre}
      dicho={dicho ?? loQueCambio(foto)}
      alCerrar={alCerrar}
      pie={
        <>
          {pide && !fallo && <p className="p-antes">{!mesa.abierta ? 'Sale en cuanto les abran la mesa.' : puede.confirma === 'mesero' ? `${elMesero(mesa.mesero)} lo confirma con ustedes y sale a la cocina.` : 'Sale directo a la cocina.'}</p>}
          <footer className="p-vista-pie">
            {estilo.ve.precios && (n > 0 || pedidas.length > 0) && (
              <p className="p-total">
                <span>{n ? 'Va a ser' : 'Llevan'}</span>
                <b className="p-num">{pesos(suma(n ? juntando : pedidas))}</b>
              </p>
            )}
            {pide ? (
              <Boton ancho onClick={alPedir}>
                {fallo ? 'Volver a intentar' : `Pedir ${platillos(n)}`}
              </Boton>
            ) : (
              <Boton ancho tono="secundario" onClick={alCerrar}>
                {lineas.length && puede.pide ? 'Pedir algo más' : 'Ver la carta'}
              </Boton>
            )}
          </footer>
        </>
      }
    >
      <MesaViva mesa={mesa} gente={foto.gente} yo={foto.yo} lineas={lineas} llama={foto.llama} />
      <EnQueVa foto={foto} fallo={fallo} />
      {gente.map((g) => (
        <DeQuien key={g.id} p={g} yo={g.id === foto.yo} lineas={lineas.filter((l) => l.de === g.id)} precios={estilo.ve.precios} quita={puede.pide} alQuitar={alQuitar} alNombrar={alNombrar} />
      ))}
    </Vista>
  )
}

/** La línea de paradas del pedido que sigue en camino. */
function EnQueVa({ foto, fallo }: { foto: Foto; fallo: boolean }) {
  const ronda = [...foto.rondas].reverse().find((r) => r.fase !== 'listo') ?? foto.rondas.at(-1)
  if (!ronda && !fallo) return null
  const suyas = foto.lineas.filter((l) => l.ronda && l.ronda === ronda?.id)
  const listas = suyas.filter((l) => l.lista)
  const [titulo, detalle] = enQueVa(foto, piezas(suyas), piezas(listas), fallo)
  return (
    <div className="p-camino" role="status">
      <Recorrido fase={fallo ? 'fallo' : ronda!.fase} avance={suyas.length ? listas.length / suyas.length : 0} receptor={ChefHatIcon} final={Dish01Icon} dice={`${titulo}. ${detalle}`} />
      <p>
        <b>{titulo}</b>
        <span>{detalle}</span>
      </p>
    </div>
  )
}

function DeQuien({ p, yo, lineas, precios, quita, alQuitar, alNombrar }: { p: Persona; yo: boolean; lineas: readonly LineaVista[]; precios: boolean; quita: boolean } & Pick<DeMesa, 'alQuitar' | 'alNombrar'>) {
  const [escribe, setEscribe] = useState(false)
  const nombre = useRef<HTMLHeadingElement>(null)
  const seQuita = (l: LineaVista) => yo && quita && !l.ronda
  return (
    <section className="p-persona" data-yo={yo ? '' : undefined} aria-label={yo ? `${p.nombre}, tú` : p.nombre}>
      <header>
        <Quien p={p} talla={34} />
        {escribe ? (
          <MiNombre
            nombre={p.nombre}
            alListo={(x) => {
              setEscribe(false)
              if (x && x !== p.nombre) alNombrar(x)
              requestAnimationFrame(() => nombre.current?.focus())
            }}
          />
        ) : (
          <>
            <h3 tabIndex={-1} ref={nombre}>{p.nombre}</h3>
            {yo && (
              <button type="button" className="p-lapiz" aria-label="Cambiar mi nombre" onClick={() => setEscribe(true)}>
                <Ico icon={PencilEdit02Icon} size={17} />
              </button>
            )}
            {precios && lineas.length > 0 && <span className="p-num">{pesos(suma(lineas.filter((l) => !l.acabo && !l.cambio)))}</span>}
          </>
        )}
      </header>
      {lineas.length ? (
        <ul data-quita={lineas.some(seQuita) ? '' : undefined}>
          {lineas.map((l) => (
            <li key={l.id} data-acabo={l.acabo || l.cambio ? '' : undefined}>
              <span className="p-cant">{l.cantidad}</span>
              <span className="p-que">
                {l.nombre}
                {l.resumen && <small>{l.resumen}</small>}
                {l.acabo && <small className="p-aviso">Ya no hay. No se pide.</small>}
                {l.cambio && <small className="p-aviso">Cambió en la carta. Elígelo otra vez.</small>}
                {l.antes !== undefined && !l.cambio && precios && <small className="p-aviso">Cambió de precio: costaba {pesos(l.antes)}</small>}
              </span>
              {precios ? <span className="p-num p-tenue">{pesos(suma([l]))}</span> : <span />}
              {seQuita(l) && (
                <button
                  type="button"
                  className="p-quita"
                  aria-label={l.cantidad > 1 ? `Quitar uno de ${l.nombre}` : `Quitar ${l.nombre}`}
                  onClick={() => {
                    // El último se lleva su botón: el foco se queda en la persona, no se pierde.
                    if (l.cantidad === 1) nombre.current?.focus({ preventScroll: true })
                    alQuitar(l)
                  }}
                >
                  <Ico icon={MinusSignIcon} size={15} stroke={2} />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-nada">Viendo la carta</p>
      )}
    </section>
  )
}

/** `alListo('')`: se quedó como estaba. */
function MiNombre({ nombre, alListo }: { nombre: string; alListo: (nombre: string) => void }) {
  const [t, setT] = useState(/^Teléfono \d+$/.test(nombre) ? '' : nombre)
  return (
    <form
      className="p-nombre"
      onSubmit={(e) => {
        e.preventDefault()
        alListo(t.trim())
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        alListo('')
      }}
    >
      <input autoFocus value={t} onChange={(e) => setT(e.target.value)} maxLength={TOPE.nombre} aria-label="Mi nombre" placeholder="Tu nombre" autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" />
      <button type="submit">Listo</button>
    </form>
  )
}
