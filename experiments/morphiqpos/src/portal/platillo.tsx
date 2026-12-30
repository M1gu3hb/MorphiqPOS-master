import { Add01Icon, Cancel01Icon, MinusSignIcon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'

import { alternada, cuantasSeEligen, diceQueFalta, MARCAS, type Opciones } from '~/data/menu'
import { ALERGENOS } from '~/data/menus/tipos'
import { useJalar } from '~/ui/jalar'

import { Boton, flechas, Ico } from './base'
import { cabeEnFila, faltaElegir, opcionesDe, precioDe } from './datos/carta'
import { pesos } from './datos/cuenta'
import { TOPE } from './datos/esquema'
import type { Foto, Grupo, Platillo } from './datos/tipos'
import type { Estilo } from './estilos'
import { FotoDe } from './foto'
import { momento } from './momentos'
import { useVentana } from './ventana'

// El platillo: lo que se elige antes de sumarlo. Lo que se quita se tacha; lo que se suma dice cuánto cuesta.

export type Elegido = { opciones: Opciones; cantidad: number; nota: string }

/** Lo mismo en los cuatro diseños: una se elige; varias se prenden y se apagan. */
function UnGrupo({ g, elegidas, precios, alTocar }: { g: Grupo; elegidas: readonly string[]; precios: boolean; alTocar: (id: string) => void }) {
  const una = g.modo === 'una'
  const quita = (g.seLee ?? g.id) === 'sin'
  const nombre = quita ? 'Toca lo que no quieras' : g.minimo || g.maximo ? `${g.nombre} · ${cuantasSeEligen(g.id).toLowerCase()}` : g.nombre
  return (
    <fieldset className="p-grupo" data-g={g.id}>
      <legend>{nombre}</legend>
      <div className={una && cabeEnFila(g) ? 'p-seg' : quita ? 'p-sin' : 'p-extras'} role={una ? 'radiogroup' : 'group'} aria-label={nombre}>
        {g.opciones.map((x) => {
          const si = elegidas.includes(x.id)
          return (
            <button key={x.id} type="button" role={una ? 'radio' : 'checkbox'} aria-checked={si} aria-disabled={(!una && !si && elegidas.length >= (g.maximo ?? Infinity)) || undefined} aria-label={quita ? `Sin ${x.nombre.toLowerCase()}` : undefined} tabIndex={una && !si ? -1 : undefined} onKeyDown={una ? flechas : undefined} onClick={() => alTocar(x.id)}>
              <span>{x.nombre}</span>
              {x.precio && precios ? <small>+{pesos(x.precio)}</small> : null}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function HojaPlatillo({ p, foto, estilo, dicho, alCerrar, alAlergia, alSumar }: { p: Platillo; foto: Foto; estilo: Estilo; dicho: string | null; alCerrar: () => void; /** Con cada letra. */ alAlergia: (texto: string) => void; alSumar: (e: Elegido, desde: Element) => void }) {
  const hoja = useRef<HTMLDivElement>(null)
  const teclas = useVentana(hoja, alCerrar)
  useJalar(hoja, true, { cierra: alCerrar, abierta: () => !!hoja.current?.isConnected, sale: true, raiz: () => hoja.current?.parentElement })
  const [o, setO] = useState<Opciones>(() => opcionesDe(p))
  const [n, setN] = useState(1)
  const [nota, setNota] = useState('')
  const [alergia, setAlergia] = useState(foto.miAlergia)
  const pide = foto.puede.pide && !p.agotado && !p.peso
  const marcas = [...(p.marcas ?? [])].filter((m) => (m === 'popular' ? estilo.ve.masPedido : estilo.ve.marcas)).map((m) => MARCAS[m])
  const toca = (g: Grupo, id: string) => {
    momento('opcion')
    setO((x) => ({ ...x, ...alternada(g.id, x, id) }))
  }
  const falta = faltaElegir(p, o)[0]
  const irAhi = () => hoja.current?.querySelector<HTMLElement>(`[data-g="${falta}"] button`)?.focus()
  const cuantos = (x: number) => {
    momento('cantidad')
    setN(Math.min(TOPE.cantidad, Math.max(1, x)))
  }
  return (
    <div className="p-hoja" data-categoria={p.categoria} onKeyDown={teclas}>
      <button type="button" className="p-hoja-fuera" aria-label="Cerrar" tabIndex={-1} onClick={alCerrar} />
      <div className="p-hoja-caja" role="dialog" aria-modal="true" aria-labelledby="p-hoja-titulo" tabIndex={-1} ref={hoja}>
        <span aria-hidden data-asa="" className="p-hoja-asa" />
        <button type="button" className="p-cierra" aria-label="Cerrar" onClick={alCerrar}>
          <Ico icon={Cancel01Icon} size={20} />
        </button>
        <div className="p-hoja-rollo">
          {estilo.ve.fotos && p.foto && <FotoDe foto={p.foto} tallas="(max-width: 560px) 100vw, 33rem" className="p-hoja-foto" luego={false} />}
          <h2 id="p-hoja-titulo">{p.nombre}</h2>
          {p.nota && <p className="p-hoja-nota">{p.nota}</p>}
          {p.alergenos && <p className="p-hoja-nota">Contiene {p.alergenos.map((a) => ALERGENOS[a]).join(', ')}.</p>}
          {p.peso && !p.agotado && foto.puede.pide && <p className="p-hoja-nota">Se cobra lo que pesa: pídeselo a tu mesero.</p>}
          {(marcas.length > 0 || p.agotado) && <p className="p-marcas">{p.agotado ? 'Se acabó por hoy' : marcas.join(' · ')}</p>}
          {!pide && estilo.ve.precios && <p className="p-hoja-precio">{pesos(p.precio)}</p>}
          {pide && (
            <>
              {(p.grupos ?? []).map((g) => (
                <UnGrupo key={g.id} g={g} elegidas={o[g.id] ?? []} precios={estilo.ve.precios} alTocar={(id) => toca(g, id)} />
              ))}
              <label className="p-campo">
                <span>Algo más para la cocina</span>
                <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="La salsa aparte" maxLength={TOPE.nota} enterKeyHint="done" autoComplete="off" />
              </label>
              <label className="p-campo" data-alergia={alergia.trim() ? '' : undefined}>
                <span>Mis alergias</span>
                <input value={alergia} onChange={(e) => {
                    setAlergia(e.target.value)
                    alAlergia(e.target.value)
                  }} placeholder="Ninguna" maxLength={TOPE.alergia} enterKeyHint="done" autoComplete="off" />
                <small role="status">{foto.sinAlergia ? `Va en lo que pidas ahora. Lo que ya salió no lo lleva: dile a ${foto.mesa.mesero || 'tu mesero'}.` : alergia.trim() ? 'Queda guardado y va escrito en todo lo que pidas tú.' : 'Dilo una vez y va en todo lo que pidas tú.'}</small>
              </label>
            </>
          )}
          {estilo.ve.fotos && p.foto?.credito && (
            <p className="p-credito">
              <a href={p.foto.credito.fuente} target="_blank" rel="noopener noreferrer">
                Foto: {p.foto.credito.autor}, {p.foto.credito.licencia}
              </a>
            </p>
          )}
        </div>
        <p className="p-dicho" data-suelto="" role="status">
          {dicho}
        </p>
        {pide && (
          <footer className="p-hoja-pie">
            <div className="p-cuantos" role="group" aria-label="Cuántos">
              <button type="button" aria-label="Uno menos" disabled={n === 1} onClick={() => cuantos(n - 1)}>
                <Ico icon={MinusSignIcon} size={18} stroke={1.8} />
              </button>
              <output aria-live="polite">{n}</output>
              <button type="button" aria-label="Uno más" disabled={n === TOPE.cantidad} onClick={() => cuantos(n + 1)}>
                <Ico icon={Add01Icon} size={18} stroke={1.8} />
              </button>
            </div>
            <Boton ancho onClick={(e) => (falta ? irAhi() : alSumar({ opciones: o, cantidad: n, nota }, e.currentTarget))}>
              {falta ? diceQueFalta(falta) : 'Sumar'}
              {!falta && <span className="p-largo">a la mesa</span>}
              {!falta && estilo.ve.precios && <span className="p-num">{pesos(precioDe(p, o) * n)}</span>}
            </Boton>
          </footer>
        )}
      </div>
    </div>
  )
}
