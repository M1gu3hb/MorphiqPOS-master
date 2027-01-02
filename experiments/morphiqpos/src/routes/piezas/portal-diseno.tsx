import { Add01Icon, ImageUpload01Icon, Store01Icon } from '@hugeicons/core-free-icons'
import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { CATEGORIAS } from '~/data/menu'
import { momento } from '~/momentos'
import { coloresDe, varsDeSeccion, type Hex, type Tema } from '~/portal/colores'
import { puertaDeMuestra, type Viste } from '~/portal/datos/puerta-de-muestra'
import { cambiarDiseno, cambiarEstilo, DISENOS, estiloDe, FONDOS, FORMAS, LETRAS, ORDEN_DISENOS, varsDeEstilo, type Cambios, type ColorDe, type DisenoId, type Estilo, type FondoId, type FormaId, type Guardado, type LetraId } from '~/portal/estilos'
import { Portal } from '~/portal/portal'
import { traeLetra } from '~/portal/trae'
import { useHayImagenes } from '~/site/datos/hay-imagenes'
import { subirPortada } from '~/site/datos/portada-del-motor'
import { Ico, teclasRadio, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Desplegable, DesplegableBoton, DesplegableCaja } from '~/ui/menus'

import { SUGERIDOS } from './portal-dice'
import { CajaDeColor } from './portal-paleta'
import { Grupo, Prende } from './portal-renglones'

// CÓMO SE VE EL PORTAL. Primero el diseño, con la carta propia ya adentro; luego color, letra y fondo, cada uno en un renglón de
// muestras que se tocan. Lo que casi nadie mueve (esquinas, logo y portada) espera en su menú.

type Pone = <K extends Exclude<keyof Cambios, 've'>>(que: K, valor: Estilo[K]) => void
type Props = {
  g: Guardado
  /** Lo demás que lleva el teléfono: el nombre, el logo, los colores de sus secciones y lo que se puede. */
  viste: Viste
  colorNegocio: Hex
  tema: Tema
  apartado: boolean
  alElegir: (d: DisenoId) => void
  alPoner: Pone
  alVolver: () => void
}

export function PanelDiseno({ g, viste, colorNegocio, tema, apartado, alElegir, alPoner, alVolver }: Props) {
  const e = estiloDe(g)
  useEffect(() => (Object.keys(LETRAS) as LetraId[]).forEach(traeLetra), [])
  return (
    <>
      <div className="pq-disenos" role="radiogroup" aria-label="Diseño del portal">
        {ORDEN_DISENOS.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={g.diseno === d} tabIndex={g.diseno === d ? 0 : -1} onKeyDown={teclasRadio} onClick={() => g.diseno !== d && alElegir(d)}>
            <Mini g={g.diseno === d ? g : cambiarDiseno(g, d)} viste={viste} colorNegocio={colorNegocio} tema={tema} />
            <span>{DISENOS[d].nombre}</span>
          </button>
        ))}
      </div>
      <Colores e={e} suyos={viste.colores} colorNegocio={colorNegocio} tema={tema} alPoner={(c) => alPoner('color', c)} />
      <Grupo titulo="Letra" lleva={LETRAS[e.letra].nombre}>
        <Muestras etiqueta="Letra" ids={Object.keys(LETRAS) as LetraId[]} valor={e.letra} nombre={(l) => LETRAS[l].nombre} alElegir={(l) => alPoner('letra', l)} className="pq-letras">
          {(l) => {
            const t = LETRAS[l].titulo
            return <b style={{ fontFamily: t.familia, fontWeight: t.peso, letterSpacing: t.aire, textTransform: t.mayusculas ? 'uppercase' : undefined, fontSize: `${1.5 * t.escala}rem` }}>Aa</b>
          }}
        </Muestras>
      </Grupo>
      <Grupo titulo="Fondo" lleva={FONDOS[e.fondo].nombre}>
        <Muestras etiqueta="Fondo" ids={Object.keys(FONDOS) as FondoId[]} valor={e.fondo} nombre={(f) => FONDOS[f].nombre} alElegir={(f) => alPoner('fondo', f)} className="pq-fondos">
          {(f) => <i data-fondo={f} data-uno={e.color.de === 'secciones' ? undefined : ''} style={vars(varsDeEstilo(cambiadoA(g, f), tema, colorNegocio))} />}
        </Muestras>
      </Grupo>
      <div className="pq-mas">
        <Resto e={e} conLogo={!!viste.negocio.logo} alPoner={alPoner} />
        {apartado && (
          <button type="button" className="pq-volver" onClick={alVolver}>
            Volver al diseño
          </button>
        )}
      </div>
    </>
  )
}

const cambiadoA = (g: Guardado, f: FondoId) => estiloDe(cambiarEstilo(g, 'fondo', f))

const ARRIBA = { vista: 'carta', vez: 0 } as const
/** El diseño en chiquito, con la carta de verdad. No se toca: es la muestra. */
const Mini = memo(function Mini({ g, viste, colorNegocio, tema }: { g: Guardado; viste: Viste; colorNegocio: Hex; tema: Tema }) {
  const [puerta] = useState(() => puertaDeMuestra({ ...viste, guardado: g }))
  useLayoutEffect(() => puerta.viste({ ...viste, guardado: g, puede: { ...viste.puede, encendido: true } }), [puerta, viste, g])
  return (
    <span className="pq-mini" inert aria-hidden>
      <span>
        <Portal puerta={puerta} colorNegocio={colorNegocio} tema={tema} lleva={ARRIBA} />
      </span>
    </span>
  )
})

/** Un renglón de muestras: una sola elegida, se toca y ya. */
export function Muestras<T extends string>({ etiqueta, ids, valor, nombre, alElegir, className, children }: { etiqueta: string; ids: readonly T[]; valor: T; nombre: (id: T) => string; alElegir: (id: T) => void; className?: string; children: (id: T) => ReactNode }) {
  return (
    <div className={`pq-muestras ${className ?? ''}`} role="radiogroup" aria-label={etiqueta}>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={valor === id}
          aria-label={nombre(id)}
          title={nombre(id)}
          tabIndex={valor === id ? 0 : -1}
          onKeyDown={teclasRadio}
          onClick={() => {
            momento('opcion')
            alElegir(id)
          }}
        >
          {children(id)}
        </button>
      ))}
    </div>
  )
}

export function Colores({ e, suyos, colorNegocio, tema, alPoner }: { e: Estilo; suyos: Viste['colores']; colorNegocio: Hex; tema: Tema; alPoner: (c: ColorDe) => void }) {
  const c = e.color
  const sugerido = c.de === 'suyo' ? SUGERIDOS.find((s) => s.hex === c.hex) : undefined
  const suyo = c.de === 'suyo' && !sugerido ? c.hex : null
  const lleva = c.de === 'secciones' ? 'Uno por sección' : c.de === 'negocio' ? 'El del negocio' : (sugerido?.nombre ?? 'El tuyo')
  const pon = (x: ColorDe) => {
    momento('opcion')
    alPoner(x)
  }
  const radio = (si: boolean, nombre: string, x: ColorDe) => ({ type: 'button' as const, role: 'radio', 'aria-checked': si, 'aria-label': nombre, title: nombre, tabIndex: si ? 0 : -1, onKeyDown: teclasRadio, onClick: () => pon(x) })
  return (
    <Grupo titulo="Color" lleva={lleva}>
      <div className="pq-muestras pq-tonos">
        <div role="radiogroup" aria-label="Color">
        <button {...radio(c.de === 'secciones', 'Uno por sección', { de: 'secciones' })}>
          <i className="pq-seis">
            {CATEGORIAS.map(({ id }) => (
              <b key={id} data-categoria={id} style={suyos[id] && vars(varsDeSeccion(suyos[id], tema))} />
            ))}
          </i>
        </button>
        <button {...radio(c.de === 'negocio', 'El del negocio', { de: 'negocio' })}>
          <i style={{ background: colorNegocio, color: coloresDe(colorNegocio, tema).sobrePunto }}>
            <Ico icon={Store01Icon} size={18} />
          </i>
        </button>
        {SUGERIDOS.map((s) => (
          <button key={s.hex} {...radio(sugerido === s, s.nombre, { de: 'suyo', hex: s.hex })}>
            <i style={{ background: s.hex }} />
          </button>
        ))}
        </div>
        <OtroColor suyo={suyo} tema={tema} alPoner={(hex) => pon({ de: 'suyo', hex })} />
      </div>
    </Grupo>
  )
}

function OtroColor({ suyo, tema, alPoner }: { suyo: Hex | null; tema: Tema; alPoner: (hex: Hex) => void }) {
  return (
    <Desplegable>
      <DesplegableBoton redondo aria-label="Otro color" title="Otro color" className="pq-otro" data-elegida={suyo ? '' : undefined}>
        {suyo ? <i style={{ background: suyo }} /> : <Ico icon={Add01Icon} size={20} />}
      </DesplegableBoton>
      <CajaDeColor titulo="Tu color" valor={suyo} tema={tema} alPoner={alPoner} />
    </Desplegable>
  )
}

/** `sinFotos`: donde se guarda todavía no caben imágenes; se dice y no se ofrece. */
export function Resto({ e, conLogo, alPoner, sinFotos = false }: { e: Estilo; conLogo: boolean; alPoner: Pone; sinFotos?: boolean }) {
  const archivo = useRef<HTMLInputElement>(null)
  const enTodos = useHayImagenes()
  const [falla, setFalla] = useState<string | null>(null)
  /** Va subiendo. `espera`: no hay red, y sigue sola cuando vuelva. */
  const [sube, setSube] = useState<'va' | 'espera' | null>(null)
  // Mientras sube se pudo cambiar otra cosa: se pone sobre lo que haya al terminar.
  const pone = useRef(alPoner)
  useLayoutEffect(() => void (pone.current = alPoner), [alPoner])
  const llega = async (f: File) => {
    setFalla(null)
    setSube('va')
    try {
      const lienzo = await recorta(f).catch(() => {
        throw new Error(NO_ABRE)
      })
      const src = enTodos && subirPortada ? await subirPortada(lienzo, () => setSube('espera')) : lienzo.toDataURL('image/webp', 0.8)
      if (src === null) return
      momento('agregar')
      pone.current('portada', src)
    } catch (e) {
      setFalla(e instanceof Error ? e.message : NO_ABRE)
      momento('error')
    } finally {
      setSube(null)
    }
  }
  return (
    <Desplegable>
      <DesplegableBoton flecha className="pq-resto">
        Esquinas, logo y portada
      </DesplegableBoton>
      <DesplegableCaja className="pq-caja-resto" side="top" sobre="edge">
        <Grupo titulo="Esquinas" lleva={FORMAS[e.forma].nombre}>
          <Muestras etiqueta="Esquinas" ids={Object.keys(FORMAS) as FormaId[]} valor={e.forma} nombre={(f) => FORMAS[f].nombre} alElegir={(f) => alPoner('forma', f)} className="pq-formas">
            {(f) => <i style={{ borderTopLeftRadius: Math.min(26, FORMAS[f].tarjeta) }} />}
          </Muestras>
        </Grupo>
        <Prende
          titulo="Tu logo"
          nota={sinFotos ? 'Todavía no sale en esta página.' : !conLogo ? 'Súbelo en «El negocio» y sale aquí.' : e.logo ? 'En lugar del nombre.' : 'Va el nombre en letras.'}
          activo={e.logo && conLogo}
          apagado={!conLogo}
          alCambiar={(si) => {
            momento(si ? 'encender' : 'apagar')
            alPoner('logo', si)
          }}
        />
        <div className="pq-portada">
          <span>
            <b>Foto de portada</b>
            <small>{sinFotos ? 'Todavía no se puede poner en esta página.' : sube === 'espera' ? 'No hay conexión. Se pone sola en cuanto vuelva.' : falla ? falla : e.portada ? 'Sale arriba de la carta.' : 'Opcional. Una foto ancha de tu lugar.'}</small>
          </span>
          {e.portada && <img src={e.portada} alt="La portada" />}
          {!sinFotos && (<span className="pq-portada-botones">
            <Boton tono="secundario" talla="chico" antes={ImageUpload01Icon} cargando={enTodos && sube !== null} onClick={() => archivo.current?.click()}>
              {e.portada ? 'Cambiar' : 'Elegir foto'}
            </Boton>
            {e.portada && (
              <Boton
                tono="fantasma"
                talla="chico"
                onClick={() => {
                  momento('quitar')
                  alPoner('portada', null)
                }}
              >
                Quitar
              </Boton>
            )}
          </span>)}
          <input
            ref={archivo}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(ev) => {
              const f = ev.target.files?.[0]
              ev.target.value = ''
              if (f) void llega(f)
            }}
          />
        </div>
      </DesplegableCaja>
    </Desplegable>
  )
}

/** Queda del tamaño justo para un teléfono: ancha y ligera. */
async function recorta(f: File) {
  const img = await createImageBitmap(f)
  const [w, h] = [1170, 660]
  const k = Math.max(w / img.width, h / img.height)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)
  img.close()
  return c
}
const NO_ABRE = 'Ese archivo no se pudo abrir. Usa un JPG o un PNG.'

/** Lo que se le cambió a cómo se ve. El saludo, el logo, la portada y las secciones son del negocio: ésos se quedan. */
export const alDiseno = (g: Guardado) => cambiarDiseno(g, g.diseno)
