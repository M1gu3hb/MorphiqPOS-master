import { Add01Icon, Delete02Icon } from '@hugeicons/core-free-icons'

import type { Mesa } from '~/data/acomodo'
import type { Pestana, Seccion } from '~/site/mapa'
import { Ico } from '~/ui/base'
import { Interruptor } from '~/ui/entradas'
import { Selector } from '~/ui/menus'

import { CampoNombre } from './salon-campo'
import { Accion, atienden, Cabeza, Fila, Porque } from './salon-ficha'

// LAS SECCIONES del piso que se ve, y la ficha de una.

const cuantas = (n: number, barra?: boolean) => (n === 0 ? 'Sin mesas' : `${n} ${barra ? 'banco' : 'mesa'}${n === 1 ? '' : 's'}`)
/** Sacarla a una pestaña propia. */
export const LA_SUYA = 'suya'

export function FichaSeccion({ seccion, mesas, pisos, sola, porque, escribe, al }: {
  seccion: Seccion
  mesas: readonly Mesa[]
  pisos: readonly Pestana[]
  /** Es la única de su piso: ya tiene su propia pestaña. */
  sola: boolean
  porque?: string
  escribe?: { mal: boolean; alEscribir: (texto: string) => void; alGuardar: (texto: string) => boolean; alCancelar: () => void }
  al: { nombrar: () => void; atiende: (mesero: number) => void; piso: (id: string) => void; abrir: (si: boolean) => void; quitar: () => void; cerrar: () => void; /** En el teléfono no hay lista de secciones: se agrega desde aquí. */ nueva?: () => void }
}) {
  const quien = mesas[0]?.mesero
  const varios = mesas.some((m) => m.mesero !== quien)
  return (
    <div className="sl-ficha">
      <Cabeza
        porque={porque}
        alCerrar={al.cerrar}
        titulo={
          <h2>
            {escribe ? (
              <CampoNombre key={seccion.id} de={seccion.nombre} etiqueta="Nombre de la sección" className="sl-nombre sl-nombre-campo" {...escribe} />
            ) : (
              <button type="button" className="sl-nombre" aria-label={`Cambiar el nombre: ${seccion.nombre}`} onClick={al.nombrar}>
                {seccion.nombre}
              </button>
            )}
          </h2>
        }
      >
        <p className="a-etiqueta mt-2">{cuantas(mesas.length, seccion.barra)}</p>
      </Cabeza>
      {quien !== undefined && (
        <Fila rotulo="Atiende">
          <Selector etiqueta="Quién atiende la sección" opciones={[...(varios ? [{ value: 'varios', label: 'Varios' }] : []), ...atienden()]} valor={varios ? 'varios' : String(quien)} alCambiar={(v) => v !== 'varios' && al.atiende(Number(v))} />
        </Fila>
      )}
      <Fila rotulo="Pestaña">
        <Selector etiqueta="Pestaña" opciones={[...pisos.map((p) => ({ value: p.id, label: p.nombre })), ...(sola ? [] : [{ value: LA_SUYA, label: 'La suya' }])]} valor={seccion.pestana} alCambiar={al.piso} />
      </Fila>
      <Fila rotulo="Abierta">
        <Interruptor etiqueta={`${seccion.nombre} abierta`} activo={!seccion.apagada} alCambiar={al.abrir} />
      </Fila>
      <div className="sl-acciones">
        {al.nueva && (
          <Accion icono={Add01Icon} onClick={al.nueva}>
            Sección
          </Accion>
        )}
        <Accion icono={Delete02Icon} onClick={al.quitar}>
          Quitar
        </Accion>
      </div>
    </div>
  )
}

/** Nada elegido: las secciones de este piso. */
export function Secciones({ secciones, mesas, porque, alElegir, alAbrir, alNueva }: { secciones: readonly Seccion[]; mesas: readonly Mesa[]; porque?: string; alElegir: (id: string) => void; alAbrir: (id: string, si: boolean) => void; alNueva: () => void }) {
  return (
    <div className="sl-ficha">
      <h2 className="a-etiqueta">Secciones</h2>
      <ul className="sl-lista">
        {secciones.map((s) => (
          <li key={s.id}>
            <button type="button" className="sl-lista-boton" onClick={() => alElegir(s.id)}>
              <span>{s.nombre}</span>
              <span className="a-etiqueta">{cuantas(mesas.filter((m) => m.zona === s.id).length, s.barra)}</span>
            </button>
            <Interruptor etiqueta={`${s.nombre} abierta`} activo={!s.apagada} alCambiar={(si) => alAbrir(s.id, si)} />
          </li>
        ))}
      </ul>
      <Porque>{porque}</Porque>
      <button type="button" className="sl-renglon" onClick={alNueva}>
        <Ico icon={Add01Icon} size={18} />
        Sección
      </button>
    </div>
  )
}
