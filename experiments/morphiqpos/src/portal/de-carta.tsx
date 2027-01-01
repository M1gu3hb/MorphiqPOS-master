import { Add01Icon, Search01Icon } from '@hugeicons/core-free-icons'

import { MARCAS, type Categoria } from '~/data/menu'

import { cx, Ico } from './base'
import { pesos } from './datos/cuenta'
import type { Foto, Persona, Platillo } from './datos/tipos'
import type { Estilo } from './estilos'
import { FotoDe } from './foto'
import { MesaViva, Quien } from './piezas'

// LAS PIEZAS DE LA CARTA. Qué se dice de un platillo, quién ya lo pidió, sumar, buscar, cómo se llama el lugar y qué mesa
// es. Cada diseño decide dónde va cada una; ninguno puede quitarle nada al comensal.

export type Seccion = { id: Categoria; nombre: string; platillos: readonly Platillo[] }
export type DeCarta = {
  foto: Foto
  estilo: Estilo
  secciones: readonly Seccion[]
  /** A qué altura de la pantalla va cada sección: su color llega con ella. */
  alFundir: (alturas: readonly number[]) => void
  alAbrir: (p: Platillo) => void
  alSumar: (p: Platillo, desde: Element) => void
  alBuscar: () => void
}

/** Con cuántas letras el nombre ya no cabe en un renglón junto a la mesa, en un teléfono; y con cuántas, ni en dos a su tamaño. */
const LARGO = { dos: 18, mas: 28 } as const
const largoDe = ({ length: n }: string) => (n > LARGO.mas ? 'mas' : n > LARGO.dos ? 'dos' : undefined)

/** El punto de en medio se queda con la palabra de antes: un renglón nunca empieza con él. */
const conSuPunto = (nombre: string) => nombre.replace(/ ·/g, '\u00a0·')

export function Casa({ negocio, estilo }: { negocio: Foto['negocio']; estilo: Estilo }) {
  if (!estilo.logo || !negocio.logo) return <h1 className="p-casa" data-largo={largoDe(negocio.nombre)} translate="no">{conSuPunto(negocio.nombre)}</h1>
  return (
    <h1 className="p-casa">
      <img className="p-logo" data-para="light" src={negocio.logo.claro} alt={negocio.nombre} />
      <img className="p-logo" data-para="dark" src={negocio.logo.oscuro} alt={negocio.nombre} />
    </h1>
  )
}

export const EstaMesa = ({ foto }: { foto: Foto }) => (
  <span className="p-cabeza-mesa">
    {foto.mesa.nombre}
    <MesaViva talla="mini" mesa={foto.mesa} gente={foto.gente} yo={foto.yo} lineas={[]} />
  </span>
)

export const Lupa = ({ alBuscar }: { alBuscar: () => void }) => (
  <button type="button" className="p-buscar" aria-label="Buscar en la carta" onClick={alBuscar}>
    <Ico icon={Search01Icon} size={20} />
  </button>
)

/** Lo que se dice de un platillo con lo que el negocio dejó prendido. */
export function datosDe(p: Platillo, { foto, estilo: { ve } }: Pick<DeCarta, 'foto' | 'estilo'>) {
  const suyas = foto.puede.pide ? foto.lineas.filter((l) => l.platillo === p.id) : []
  return {
    popular: !!p.marcas?.includes('popular') && ve.masPedido,
    nota: ve.descripciones ? p.nota : '',
    marcas: ve.marcas ? (p.marcas ?? []).filter((m) => m !== 'popular').map((m) => MARCAS[m]) : [],
    precio: ve.precios ? pesos(p.precio) : null,
    foto: ve.fotos ? (p.foto ?? null) : null,
    /** Lo que se está juntando: lo que ya salió no cuenta en el botón. */
    mios: suyas.filter((l) => l.de === foto.yo && !l.ronda).reduce((n, l) => n + l.cantidad, 0),
    quienes: ve.quienPidio ? foto.gente.filter((g) => suyas.some((l) => l.de === g.id)) : [],
    seSuma: foto.puede.pide && !p.agotado,
  }
}

/** Toda la ficha abre el platillo; el «+» va encima. */
export const Abre = ({ p, d, alAbrir }: { p: Platillo; d: ReturnType<typeof datosDe>; alAbrir: DeCarta['alAbrir'] }) => (
  <button type="button" className="p-abre" onClick={() => alAbrir(p)} aria-label={`${p.nombre}${d.precio ? `, ${d.precio}` : ''}${p.agotado ? ', se acabó por hoy' : ''}. Ver${d.seSuma ? ' y elegir' : ''}`} />
)

/** De quién más de la mesa ya es ese platillo. Con más de cuatro, no caben: se ven cuatro y se dicen todos. */
export function Quienes({ gente, talla = 28 }: { gente: readonly Persona[]; talla?: number }) {
  if (!gente.length) return null
  return (
    <span className="p-quienes" role="img" aria-label={`Ya lo pidió: ${gente.map((q) => q.nombre).join(', ')}`}>
      {gente.slice(0, 4).map((q) => (
        <Quien key={q.id} p={q} talla={talla} />
      ))}
    </span>
  )
}

export const Mas = ({ p, mios, alSumar, children }: { p: Platillo; mios: number; alSumar: DeCarta['alSumar']; children?: string }) => (
  <button type="button" className="p-mas" data-tiene={mios || undefined} data-largo={children ? '' : undefined} aria-label={mios ? `${p.nombre}: llevas ${mios}, sumar otro` : `Sumar ${p.nombre}`} onClick={(e) => alSumar(p, e.currentTarget)}>
    {children && <b>{children}</b>}
    {mios ? <span>{mios}</span> : <Ico icon={Add01Icon} size={20} stroke={1.8} />}
  </button>
)

/** Lo que va en lugar de la carta mientras llega, o si no hay nada que enseñar. `null`: ya hay carta. */
export function SinCarta({ foto, secciones }: Pick<DeCarta, 'foto' | 'secciones'>) {
  if (!foto.trayendo) return secciones.length ? null : <p className="p-aire">La carta está vacía por ahora. Pregúntale a tu mesero qué hay hoy.</p>
  return (
    <div className="p-huesos" role="status" aria-label="Trayendo la carta" data-categoria={secciones[0]?.id ?? 'entradas'}>
      <i data-gran="" />
      {[0, 1, 2, 3].map((k) => (
        <i key={k} />
      ))}
    </div>
  )
}

/** El platillo en un renglón. El primero de su sección, si es de lo más pedido, va en grande. */
export function Renglon({ p, primero, foto, estilo, alAbrir, alSumar }: { p: Platillo; primero?: boolean } & Pick<DeCarta, 'foto' | 'estilo' | 'alAbrir' | 'alSumar'>) {
  const d = datosDe(p, { foto, estilo })
  const grande = primero && d.popular
  const marcas = [...(d.popular && !grande ? [MARCAS.popular] : []), ...d.marcas]
  const precio = d.precio && <span className="p-precio">{d.precio}</span>
  // Con su foto a la derecha, el precio va con lo que se lee.
  const conFoto = !!d.foto && !grande
  return (
    <article className={cx('p-platillo', grande && 'p-grande')} data-agotado={p.agotado ? '' : undefined} data-foto={d.foto ? 'foto' : undefined}>
      {d.foto && <FotoDe foto={d.foto} tallas={grande ? '23rem' : '6rem'} />}
      <Abre p={p} d={d} alAbrir={alAbrir} />
      <div className="p-dice">
        {grande && <span className="p-lomas">Lo más pedido</span>}
        <h3>{p.nombre}</h3>
        {d.nota && <p>{d.nota}</p>}
        {(marcas.length > 0 || p.agotado) && <p className="p-marcas">{p.agotado ? 'Se acabó por hoy' : marcas.join(' · ')}</p>}
        {conFoto && precio}
      </div>
      <div className="p-lado">
        {!conFoto && precio}
        <span className="p-accion">
          <Quienes gente={d.quienes} />
          {d.seSuma && <Mas p={p} mios={d.mios} alSumar={alSumar} />}
        </span>
      </div>
    </article>
  )
}
