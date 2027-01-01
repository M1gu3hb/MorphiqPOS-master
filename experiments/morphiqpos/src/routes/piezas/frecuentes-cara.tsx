import { Add01Icon, ImageUpload01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { coloresDeCara } from '~/fidelidad/cara/colores'
import { AL_SELLAR, AVANCES, cambiar, conDiseno, DISENOS, esEscena, estiloDe, LARGO, MATERIALES, SELLOS, type Acabado, type AlSellar, type AvanceId, type Cambios, type DisenoId, type Guardado, type Material, type SelloId } from '~/fidelidad/cara/estilos'
import { enSitio, FORMA } from '~/fidelidad/cara/formas'
import { fotoDeCara, logoDeCara } from '~/fidelidad/cara/imagen'
import { LETRAS, traeLetra, type LetraDeCara } from '~/fidelidad/cara/letras'
import type { Avance } from '~/fidelidad/datos/vista'
import { momento } from '~/momentos'
import type { Hex } from '~/portal/colores'
import { LETRAS as DE_SIEMPRE } from '~/portal/estilos'
import { MOTOR } from '~/site/datos/encendido'
import { Ico, teclasRadio, vars } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { CAMPO } from '~/ui/entradas'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo, Selector } from '~/ui/menus'

import { Disenos } from './frecuentes-disenos'
import { Muestras } from './portal-diseno'
import { Paleta } from './portal-paleta'
import { Grupo, Prende } from './portal-renglones'

// CÓMO SE VE LA TARJETA. Primero el diseño; luego de qué está hecha, sus colores, su sello y su letra, cada cosa en un renglón que se
// toca y se ve al instante en la de verdad. La frase, el logo y la foto esperan en su menú.

const PAREJAS: readonly { color: Hex; sello2: Hex; nombre: string }[] = [
  { color: '#2a1230', sello2: '#ff8a4c', nombre: 'Obispo y naranja' },
  { color: '#f5ecdb', sello2: '#a3261c', nombre: 'Crema y vino' },
  { color: '#12352b', sello2: '#e8c27a', nombre: 'Botella y latón' },
  { color: '#ffc53d', sello2: '#c2261c', nombre: 'Mostaza y rojo' },
  { color: '#1d3f8f', sello2: '#ffd9c2', nombre: 'Añil y durazno' },
]
const parejaDe = (color: Hex, sello2: Hex) => PAREJAS.find((p) => p.color === color && p.sello2 === sello2)

type Props = {
  g: Guardado
  negocio: string
  avance: Avance
  /** El logo que ya subió en «El negocio», en sus dos fondos. */
  logoDeCasa: { claro: string; oscuro: string } | null
  apartado: boolean
  guardado: (que: string) => ReactNode
  alPoner: (que: string, nuevo: Guardado) => void
}
export function PanelCara({ g, negocio, avance, logoDeCasa, apartado, guardado, alPoner }: Props) {
  const e = estiloDe(g)
  const pon = (que: string, c: Cambios) => alPoner(que, cambiar(g, c))
  // Lo que se le hizo a cada diseño en esta visita: probar otro y regresar no lo pierde.
  const probados = useRef<Partial<Record<DisenoId, Guardado>>>({})
  const elige = (d: DisenoId) => {
    momento('opcion')
    probados.current[g.diseno] = g
    const { logo, foto, frase } = g.cambios
    const suyo = probados.current[d]
    alPoner('diseno', suyo ? cambiar(suyo, Object.fromEntries(Object.entries({ logo, foto, frase }).filter(([, v]) => v !== undefined))) : conDiseno(g, d))
  }
  // Las cinco de siempre; si el diseño trae la suya, va primero.
  const suya = DISENOS[g.diseno].estilo.letra
  const letras = [...new Set<LetraDeCara>([suya, ...(Object.keys(DE_SIEMPRE) as LetraDeCara[])])].slice(0, 5)
  useEffect(() => letras.forEach(traeLetra), [suya])
  const c = coloresDeCara(e.material, e.color, e.sello2)
  const { acabados, nombre: material } = MATERIALES[e.material]
  return (
    <>
      <Disenos g={g} negocio={negocio} avance={avance} alElegir={elige} />
      <Grupo titulo="Material" lleva={material} guardado={guardado('material')}>
        <div className="fe-renglon">
          <Muestras etiqueta="Material" ids={Object.keys(MATERIALES) as Material[]} valor={e.material} nombre={(m) => MATERIALES[m].nombre} alElegir={(m) => pon('material', { material: m, acabado: MATERIALES[m].acabados[0].id })} className="fe-materiales">
            {(m) => <i data-de={m} style={vars({ '--de': c.base, '--foto': `url("${estiloDe(cambiar(g, { material: 'foto' })).foto}")` })} />}
          </Muestras>
          <Selector<Acabado> etiqueta="Acabado" opciones={acabados.map((a) => ({ value: a.id, label: a.nombre }))} valor={e.acabado} alCambiar={(acabado) => (momento('opcion'), pon('material', { acabado }))} />
        </div>
      </Grupo>
      <Colores color={e.color} sello2={e.sello2} ajustado={c.ajustado} guardado={guardado('color')} alPoner={(x) => (momento('opcion'), pon('color', x))} />
      <Grupo titulo="Sello" lleva={AL_SELLAR[e.alSellar]} guardado={guardado('sello')}>
        <div className="fe-renglon">
          <Formas valor={e.sello} avance={e.avance} conDibujo={esEscena(e.acomodo)} alPoner={(x) => pon('sello', x)} />
          <Muestras etiqueta="Qué pasa al sellar" ids={Object.keys(AL_SELLAR) as AlSellar[]} valor={e.alSellar} nombre={(a) => AL_SELLAR[a]} alElegir={(alSellar) => pon('sello', { alSellar })} className="fe-sellar">
            {(a) => <Muestrita forma={e.sello} de={a} fondo={c.base} tinta={c.sello} />}
          </Muestras>
        </div>
      </Grupo>
      <Grupo titulo="Letra" lleva={LETRAS[e.letra].nombre} guardado={guardado('letra')}>
        <Muestras etiqueta="Letra" ids={letras.includes(e.letra) ? letras : [e.letra, ...letras].slice(0, 5)} valor={e.letra} nombre={(l) => LETRAS[l].nombre} alElegir={(letra) => pon('letra', { letra })} className="pq-letras">
          {(l) => {
            const t = LETRAS[l].titulo
            return <b style={{ fontFamily: t.familia, fontWeight: t.peso, letterSpacing: t.aire, textTransform: t.mayusculas ? 'uppercase' : undefined, fontSize: `${1.5 * t.escala}rem` }}>Aa</b>
          }}
        </Muestras>
      </Grupo>
      <div className="pq-mas">
        <Resto e={e} logoDeCasa={logoDeCasa} oscura={c.oscura} alPoner={pon} />
        {guardado('frase') || guardado('logo') || guardado('foto') || guardado('diseno') || guardado('vuelta')}
        {apartado && !guardado('vuelta') && (
          <button
            type="button"
            className="pq-volver"
            onClick={() => {
              momento('deshacer')
              delete probados.current[g.diseno]
              alPoner('vuelta', conDiseno(g, g.diseno))
            }}
          >
            Volver al diseño
          </button>
        )}
      </div>
    </>
  )
}

function Colores({ color, sello2, ajustado, guardado, alPoner }: { color: Hex; sello2: Hex; ajustado: boolean; guardado: ReactNode; alPoner: (c: Pick<Cambios, 'color' | 'sello2'>) => void }) {
  const elegida = parejaDe(color, sello2)
  const [cual, setCual] = useState<'color' | 'sello2'>('color')
  return (
    <Grupo titulo="Colores" lleva={elegida?.nombre ?? 'Los tuyos'} guardado={guardado}>
      <div className="pq-muestras pq-tonos">
        <div role="radiogroup" aria-label="Colores">
          {PAREJAS.map((p, i) => (
            <button key={p.nombre} type="button" role="radio" aria-checked={p === elegida} aria-label={p.nombre} title={p.nombre} tabIndex={p === elegida || (!elegida && i === 0) ? 0 : -1} onKeyDown={teclasRadio} onClick={() => alPoner({ color: p.color, sello2: p.sello2 })}>
              <i className="fe-pareja" style={vars({ '--uno': p.color, '--dos': p.sello2 })} />
            </button>
          ))}
        </div>
        <Desplegable>
          <DesplegableBoton redondo aria-label="Otros colores" title="Otros colores" className="pq-otro" data-elegida={elegida ? undefined : ''}>
            {elegida ? <Ico icon={Add01Icon} size={20} /> : <i className="fe-pareja" style={vars({ '--uno': color, '--dos': sello2 })} />}
          </DesplegableBoton>
          <DesplegableCaja className="pq-caja-color" side="top" sobre="edge" align="end">
            <DesplegableTitulo>Tus colores</DesplegableTitulo>
            <Segmentado
              etiqueta="Cuál se cambia"
              talla="md"
              opciones={[
                { value: 'color', label: 'La tarjeta' },
                { value: 'sello2', label: 'Los sellos' },
              ]}
              valor={cual}
              alCambiar={setCual}
            />
            <Paleta valor={cual === 'color' ? color : sello2} alPoner={(hex) => alPoner({ [cual]: hex })} />
            {ajustado && <p className="pq-ajustado">Los sellos van un poco más fuertes, para que se noten.</p>}
          </DesplegableCaja>
        </Desplegable>
      </div>
    </Grupo>
  )
}

const Forma = ({ id }: { id: SelloId }) => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d={enSitio(FORMA[id], { x: 12, y: 12, r: 9.5 })} fill="currentColor" />
  </svg>
)
function Formas({ valor, avance, conDibujo, alPoner }: { conDibujo: boolean; valor: SelloId; avance: AvanceId; alPoner: (c: Pick<Cambios, 'sello' | 'avance'>) => void }) {
  return (
    <Desplegable>
      <DesplegableBoton redondo aria-label={`Forma del sello: ${SELLOS[valor]}`} title="Forma del sello" className="fe-forma">
        <Forma id={valor} />
      </DesplegableBoton>
      <DesplegableCaja className="fe-caja-formas" side="top" sobre="edge" align="start">
        <DesplegableTitulo>Lo que se junta</DesplegableTitulo>
        <Segmentado etiqueta="Cómo se ve lo que se junta" talla="md" opciones={(Object.keys(AVANCES) as AvanceId[]).filter((a) => a !== 'propio' || conDibujo).map((value) => ({ value, label: AVANCES[value] }))} valor={avance} alCambiar={(v) => alPoner({ avance: v })} />
        <Muestras etiqueta="Forma del sello" ids={Object.keys(SELLOS) as SelloId[]} valor={valor} nombre={(s) => SELLOS[s]} alElegir={(sello) => alPoner({ sello })} className="fe-formas">
          {(s) => <Forma id={s} />}
        </Muestras>
      </DesplegableCaja>
    </Desplegable>
  )
}
/** Qué queda en la tarjeta: una gota que brilla, tinta, un hoyo o una estampa metálica. */
const Muestrita = ({ forma, de, fondo, tinta }: { forma: SelloId; de: AlSellar; fondo: string; tinta: string }) => (
  <i className="fe-muestrita" data-de={de} style={vars({ '--fondo': fondo, '--tinta': tinta })}>
    <Forma id={forma} />
  </i>
)

type E = ReturnType<typeof estiloDe>
function Resto({ e, logoDeCasa, oscura, alPoner }: { e: E; logoDeCasa: Props['logoDeCasa']; oscura: boolean; alPoner: (que: string, c: Cambios) => void }) {
  return (
    <Desplegable>
      <DesplegableBoton flecha className="pq-resto">
        {/* Con el motor todavía no hay dónde guardar imágenes: no se ofrece subirlas. */}
        {MOTOR ? (e.material === 'foto' ? 'Foto y frase' : 'Frase') : e.material === 'foto' ? 'Foto, frase y logo' : 'Frase y logo'}
      </DesplegableBoton>
      <DesplegableCaja className="pq-caja-resto" side="top" sobre="edge">
        {e.material === 'foto' && (
          <>
            {!MOTOR && <Imagen titulo="La foto" nota="Ancha y con luz. Llena toda la tarjeta." valor={e.foto} hace={fotoDeCara} quita={null} alPoner={(foto) => alPoner('foto', { foto })} />}
            <Prende titulo="Se va pintando" nota="Empieza sin color y se pinta con cada visita." activo={e.revela} alCambiar={(revela) => (momento(revela ? 'encender' : 'apagar'), alPoner('foto', { revela }))} />
          </>
        )}
        <Frase valor={e.frase} alPoner={(frase) => alPoner('frase', { frase })} />
        {!MOTOR && (
          <Imagen
            titulo="Tu logo"
            nota={e.logo ? 'En lugar del nombre.' : 'Va tu nombre en letras.'}
            valor={e.logo}
            hace={logoDeCara}
            quita="Quitar"
            alPoner={(logo) => alPoner('logo', { logo })}
            otra={logoDeCasa && !e.logo ? { texto: 'Usar el del negocio', alHacer: () => alPoner('logo', { logo: oscura ? logoDeCasa.oscuro : logoDeCasa.claro }) } : null}
          />
        )}
      </DesplegableCaja>
    </Desplegable>
  )
}
function Frase({ valor, alPoner }: { valor: string; alPoner: (v: string) => void }) {
  const [escrita, setEscrita] = useState(valor)
  return (
    <label className="fe-campo">
      <b>Frase</b>
      <input className={CAMPO} value={escrita} maxLength={LARGO.frase} placeholder="Sin frase" autoComplete="off" onChange={(ev) => (setEscrita(ev.target.value), alPoner(ev.target.value))} />
    </label>
  )
}

type DeImagen = { titulo: string; nota: string; valor: string | null; hace: (f: File) => Promise<string>; quita: string | null; alPoner: (src: string | null) => void; otra?: { texto: string; alHacer: () => void } | null }
function Imagen({ titulo, nota, valor, hace, quita, alPoner, otra }: DeImagen) {
  const archivo = useRef<HTMLInputElement>(null)
  const [falla, setFalla] = useState(false)
  const toma = (f: File | undefined) =>
    f &&
    hace(f).then(
      (src) => {
        setFalla(false)
        momento('agregar')
        alPoner(src)
      },
      () => {
        setFalla(true)
        momento('error')
      },
    )
  return (
    <div className="pq-portada">
      <span>
        <b>{titulo}</b>
        <small role={falla ? 'alert' : undefined}>{falla ? 'Ese archivo no se pudo abrir. Usa un JPG o un PNG.' : nota}</small>
      </span>
      <span className="pq-portada-botones">
        <Boton tono="secundario" talla="chico" antes={ImageUpload01Icon} onClick={() => archivo.current?.click()}>
          {valor ? 'Cambiar' : 'Subir'}
        </Boton>
        {otra && (
          <Boton tono="fantasma" talla="chico" onClick={() => (momento('agregar'), otra.alHacer())}>
            {otra.texto}
          </Boton>
        )}
        {quita && valor && (
          <Boton tono="fantasma" talla="chico" onClick={() => (momento('quitar'), alPoner(null))}>
            {quita}
          </Boton>
        )}
      </span>
      <input
        ref={archivo}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          ev.target.value = ''
          void toma(f)
        }}
      />
    </div>
  )
}
