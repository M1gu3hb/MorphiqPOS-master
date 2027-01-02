import { Add01Icon, ArrowRight01Icon, Camera01Icon, Delete02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useRef, useState } from 'react'

import { usanGrupo } from '~/data/carta-editar'
import { conPlatilloEn, vaA } from '~/data/estaciones'
import { CATEGORIAS, GRUPOS, kilos, MARCAS, porCuanto, type DondeSeVe, type GrupoId, type Platillo } from '~/data/menu'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { useAlmacen } from '~/site/almacen'
import { agotar, agregarGrupo, darDeBaja, editar, useCarta, useLoDeLaCarta, verEn } from '~/site/carta'
import { MOTOR } from '~/site/datos/encendido'
import { despues } from '~/site/datos/gesto'
import { useHayImagenes } from '~/site/datos/hay-imagenes'
import { cocinaGuardada, guardarEstaciones, useEstaciones } from '~/site/estaciones'
import { fotoDe, ponerFoto, quitarFoto } from '~/site/fotos-carta'
import { cambiarNegocio } from '~/site/negocio-vivo'
import type { Quedo } from '~/site/se-guarda'

import { avisar } from '../aviso'
import { Ico } from '../base'
import { Boton } from '../controles'
import { NumeroEnSuLugar, TextoEnSuLugar, type Deshacer } from '../en-su-lugar'
import { FilaInterruptor } from '../entradas'
import { Selector } from '../menus'
import { Motivos } from '../motivos'
import { PlatilloFoto, useModoFoto } from '../platillo-foto'
import { Senal, useSenal } from '../senal'
import type { Nombre } from '../senal-dice'
import { cambiarPrecio } from './cambiar-precio'
import { cuentasDe } from './cuentas'
import { MedidasDelPlatillo } from './medidas-platillo'
import { OpcionesDelGrupo } from './opciones-grupo'

// LA FICHA VIVA: el platillo tal como sale en Tomar orden, y se corrige ahí mismo. El nombre, lo que lleva, el precio y la foto
// se tocan sobre la tarjeta; lo que no se ve en ella va debajo. Todo queda al salir del campo y todo se deshace.

const DONDE: readonly { id: DondeSeVe; nombre: string }[] = [
  { id: 'orden', nombre: 'Tomar orden' },
  { id: 'mesa', nombre: 'Menú de la mesa' },
  { id: 'llevar', nombre: 'Para llevar' },
]

/** «Cuesta $62 · deja 84 % · hay para 14». Lo que no se sabe se dice, no se inventa. */
const useCuentas = (p: Platillo) => cuentasDe(useAlmacen(), p)

function LaTarjeta({ p, d }: { p: Platillo; d: Deshacer }) {
  const enTodos = useHayImagenes()
  const modo = useModoFoto(p.id)
  // Donde se guardan, la que ya tiene se ve aquí aunque en Tomar orden vayan sin foto.
  const escondida = enTodos && !modo && Boolean(fotoDe(p.id))
  const foto = escondida ? 'foto' : modo
  const senal = useSenal(`foto ${p.id}`)
  const archivo = useRef<HTMLInputElement>(null)
  const [sube, setSube] = useState(false)
  const cambia = (c: Parameters<typeof editar>[1]) => {
    d.anota(editar(p.id, c))
    momento('opcion')
  }
  /** Se ve ya. Donde se guarda en el servidor, la señal dice cuándo quedó. */
  const ponla = async (hace: () => Promise<() => Quedo>, como: Nombre) => {
    let regresa = await hace()
    let quedo: Quedo = true
    const una = d.anota(() => void (quedo = regresa()))
    if (!enTodos) return
    const otra = () => {
      void hace().then((r) => (regresa = r))
      return 'va' as const
    }
    senal.anota({ ...como, clave: 'foto', deshacer: () => (una(), quedo), otra }, 'va')
  }
  const llega = async (f: Blob | undefined) => {
    if (!f) return
    setSube(true)
    try {
      await ponla(() => ponerFoto(p.id, f), { que: 'Foto', dice: 'guardada' })
      momento('agregar')
    } catch (e) {
      momento('error')
      avisar({ titulo: 'La foto no se puso', detalle: e instanceof Error ? e.message : undefined, tono: 'mal', icono: Camera01Icon })
    } finally {
      setSube(false)
    }
  }
  return (
    <ul
      className="a-ficha-viva"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void llega(e.dataTransfer.files[0])
      }}
    >
      <li className="a-hueco" data-foto={foto}>
        <article className="a-cristal a-platillo flex min-h-[10.75rem] flex-col p-4" data-talla="ficha" data-categoria={p.categoria} data-agotado={p.agotado ? '' : undefined}>
          {foto && <PlatilloFoto key={p.id} id={p.id} modo={foto} tallas="20rem" />}
          {p.marcas && <p className="mb-2 text-[0.75rem] leading-tight font-medium text-suave">{p.marcas.map((m) => MARCAS[m]).join(' · ')}</p>}
          <h3 className="text-[0.9375rem] leading-snug font-medium">
            <TextoEnSuLugar valor={p.nombre} etiqueta="Nombre del platillo" largo={48} puede={(t) => t.length >= 3} alGuardar={(nombre) => cambia({ nombre })} />
          </h3>
          <p className="a-etiqueta mt-1">
            <TextoEnSuLugar valor={p.nota} etiqueta="Qué lleva" pista="Qué lleva" puede={() => true} alGuardar={(nota) => cambia({ nota })} />
          </p>
          <div className="mt-auto flex items-end justify-between gap-2 pt-4">
            <p data-precio className="text-[1.25rem] leading-none font-light tracking-[-0.02em] tabular-nums">
              <NumeroEnSuLugar valor={p.precio} etiqueta="Precio" antes="$" decimales={2} alGuardar={(precio) => cambiarPrecio(p, precio, d)} />
              {p.peso && <span className="text-[0.8125rem] font-normal tracking-normal text-suave">{porCuanto(p)}</span>}
            </p>
            {p.agotado && <span className="text-[0.875rem] font-semibold">Agotado</span>}
          </div>
        </article>
        <Boton tono="secundario" talla="chico" antes={Camera01Icon} cargando={sube} className="a-ficha-viva-foto" onClick={() => archivo.current?.click()}>
          {foto ? 'Cambiar foto' : 'Poner foto'}
        </Boton>
        {MOTOR && !enTodos && foto && <p className="a-etiqueta mt-2">Por ahora la foto sólo se ve aquí, mientras no se cierre la página</p>}
        {enTodos && foto && (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
            <Boton tono="fantasma" talla="chico" antes={Delete02Icon} onClick={() => (momento('quitar'), void ponla(async () => quitarFoto(p.id), { listo: 'Foto quitada' }))} data-sonido="ninguno">
              Quitar foto
            </Boton>
            {escondida && (
              <Boton tono="fantasma" talla="chico" onClick={() => (momento('opcion'), cambiarNegocio({ fotos: 'foto' }))}>
                Enseñar las fotos en Tomar orden
              </Boton>
            )}
          </div>
        )}
        <input ref={archivo} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void llega(e.target.files?.[0]).then(() => (e.target.value = ''))} />
        {enTodos && <Senal de={senal} muestra=".a-ficha-viva .a-platillo" panel=".a-ficha-viva" />}
      </li>
    </ul>
  )
}

/** Le toca la estación de su sección; se cambia sólo para este platillo. Con una sola estación no hay nada que decir. */
function SePreparaEn({ p, d }: { p: Platillo; d: Deshacer }) {
  const [deCocina, lo] = [useEstaciones(), useLoDeLaCarta()]
  const cocina = MOTOR ? { estaciones: lo.estaciones, de: lo.de, aparte: p.estacion ? { [p.id]: p.estacion } : {} } : deCocina
  if (cocina.estaciones.length < 2) return null
  const deLosSuyos = cocina.de[p.categoria]
  // La misma de los suyos no se guarda: si esa sección cambia de estación, él se va con ella.
  const pon = (id: string | null) => guardarEstaciones(conPlatilloEn(cocinaGuardada(), p.id, id))
  const seccion = CATEGORIAS.find((x) => x.id === p.categoria)?.nombre
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-[0.9375rem] font-medium">Se prepara en</p>
      <Selector
        etiqueta={`Dónde se prepara ${p.nombre}`}
        opciones={cocina.estaciones.map((e) => ({ value: e.id, label: e.id === deLosSuyos ? `${e.nombre}, como ${seccion}` : e.nombre }))}
        valor={vaA(cocina, p)}
        alCambiar={(id) => {
          if (id === vaA(cocina, p)) return
          const antes = cocina.aparte?.[p.id] ?? null
          if (MOTOR) d.anota(editar(p.id, { estacion: id === deLosSuyos ? undefined : id }))
          else {
            pon(id === deLosSuyos ? null : id)
            d.anota(() => pon(antes))
          }
          momento('opcion')
        }}
      />
    </div>
  )
}

export function FichaViva({ p, d, alVoltear, alCerrar }: { p: Platillo; d: Deshacer; alVoltear: () => void; alCerrar: () => void }) {
  const carta = useCarta()
  const lo = useLoDeLaCarta()
  const c = useCuentas(p)
  const grupos = MOTOR ? lo.grupos : (Object.keys(GRUPOS) as GrupoId[])
  const [grupo, setGrupo] = useState<GrupoId | null>(null)
  const alterna = (g: GrupoId) => {
    const antes = p.grupos ?? []
    // El orden es el de siempre, no el del toque: así cocina los lee igual en todos los platillos.
    const quedan = grupos.filter((x) => (x === g ? !antes.includes(g) : antes.includes(x)))
    d.anota(editar(p.id, { grupos: quedan.length ? quedan : undefined }))
    momento('opcion')
  }
  const quitar = () => {
    const listo = darDeBaja(p.id, true)
    momento('quitar')
    alCerrar()
    despues(listo, () => avisar({ titulo: `Salió de la carta: ${p.nombre}`, detalle: 'Las cuentas que ya lo traen lo siguen cobrando', icono: Delete02Icon, accion: { texto: 'Deshacer', alHacer: () => void darDeBaja(p.id, false) } }))
  }
  const otroGrupo = () => {
    despues(agregarGrupo(p.id), (id) => {
      if (id) setGrupo(id)
      momento('agregar')
    })
  }
  const cuesta = (
    <span className="min-w-0">
      <span className="block text-[0.9375rem] font-medium">Receta y costo</span>
      <span className="a-etiqueta block text-pretty tabular-nums">
        {!c.conReceta ? 'Todavía no tiene receta' : [c.costo === null ? 'Falta el costo de un insumo' : `Cuesta ${mxn(c.costo)} y deja ${c.margen} %`, c.alcanza && (c.alcanza.platillos === 0 ? `no hay ${MOTOR ? 'con qué hacerlo' : c.alcanza.primero?.toLowerCase()}` : `hay para ${c.alcanza.platillos}${kilos(p)}`)].filter(Boolean).join(' · ')}
      </span>
    </span>
  )
  return (
    <div className="grid grid-cols-1 gap-5">
      <LaTarjeta p={p} d={d} />
      <button type="button" onClick={alVoltear} data-sonido="ninguno" className="a-hundido a-voltea-boton press flex w-full cursor-pointer items-center justify-between gap-3 rounded-ficha px-4 py-3 text-left">
        {cuesta}
        <Ico icon={ArrowRight01Icon} size={18} className="shrink-0" />
      </button>
      <Motivos
        titulo="Sección"
        opciones={CATEGORIAS.map((x) => x.nombre)}
        valor={CATEGORIAS.find((x) => x.id === p.categoria)?.nombre ?? null}
        alElegir={(n) => {
          const categoria = CATEGORIAS.find((x) => x.nombre === n)?.id
          if (categoria && categoria !== p.categoria) d.anota(editar(p.id, { categoria }))
        }}
      />
      <SePreparaEn p={p} d={d} />
      {MOTOR && <MedidasDelPlatillo p={p} d={d} />}
      <fieldset>
        <legend className="text-[0.9375rem] font-medium">Qué se le puede pedir</legend>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {grupos.map((g) => (
            <button key={g} type="button" aria-pressed={Boolean(p.grupos?.includes(g))} onClick={() => alterna(g)} className="a-pestana press cursor-pointer">
              {GRUPOS[g].nombre}
            </button>
          ))}
          {MOTOR && (
            <button type="button" onClick={otroGrupo} className="press flex min-h-11 cursor-pointer items-center gap-2 px-1 text-[0.875rem] font-medium">
              <Ico icon={Add01Icon} size={16} /> Otra pregunta
            </button>
          )}
        </div>
        {p.grupos?.map((g) => (
          <OpcionesDelGrupo key={g} id={g} usan={usanGrupo(carta, g).length} abierto={grupo === g} alAbrir={(a) => setGrupo(a ? g : null)} d={d} />
        ))}
      </fieldset>
      <fieldset>
        <legend className="text-[0.9375rem] font-medium">Se ve en</legend>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {DONDE.map((x) => {
            const seVe = !p.oculto?.includes(x.id)
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={seVe}
                onClick={() => {
                  d.anota(verEn(p.id, x.id, !seVe))
                  momento('opcion')
                }}
                className="a-pestana press cursor-pointer"
              >
                {x.nombre}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="border-t border-raya">
        <FilaInterruptor
          activo={Boolean(p.agotado)}
          alCambiar={(v) => {
            void agotar(p.id, v)
            momento(v ? 'agotado' : 'deshacer')
          }}
          titulo="Agotado hoy"
        />
      </div>
      <div className="-mt-2">
        <Boton tono="fantasma" talla="chico" antes={Delete02Icon} onClick={quitar} data-sonido="ninguno">
          Quitar de la carta
        </Boton>
      </div>
    </div>
  )
}

/** El botón que deshace lo último de esta ficha. Sólo está cuando hay qué deshacer. */
export const BotonDeshacer = ({ d }: { d: Deshacer }) =>
  d.hay ? (
    <Boton
      tono="secundario"
      talla="chico"
      antes={Undo02Icon}
      className="a-asoma"
      onClick={() => {
        d.deshace()
        momento('deshacer')
      }}
      data-sonido="ninguno"
    >
      Deshacer
    </Boton>
  ) : null
