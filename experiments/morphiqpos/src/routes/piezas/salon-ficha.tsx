import { Cancel01Icon, Copy01Icon, Delete02Icon, RotateClockwiseIcon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import type { Mesa } from '~/data/acomodo'
import { MAX_SILLAS } from '~/data/mapa'
import { MESEROS } from '~/data/restaurante'
import type { Forma } from '~/data/salon'
import { comoSeLlama, porQueNoSeQuita, type Pestana, type Seccion } from '~/site/mapa'
import { pedirMesa } from '~/site/qr'
import { navegar } from '~/site/router'
import { Ico, teclasRadio, type IconoDe } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Contador } from '~/ui/entradas'
import { Selector } from '~/ui/menus'

import { FORMAS } from './salon-charola'

// LA FICHA de la mesa que se tocó, y las piezas que comparte con la de la sección.

export const Fila = ({ rotulo, children }: { rotulo: string; children: ReactNode }) => (
  <div className="sl-fila">
    <span className="a-etiqueta">{rotulo}</span>
    {children}
  </div>
)

export const Accion = ({ icono, onClick, children }: { icono: IconoDe; onClick: () => void; children: ReactNode }) => (
  <button type="button" className="sl-accion" onClick={onClick}>
    <Ico icon={icono} size={18} />
    {children}
  </button>
)

/** Por qué no se pudo, dicho donde se estaba. */
export const Porque = ({ children }: { children?: string }) =>
  children ? (
    <p role="alert" className="sl-aviso">
      {children}
    </p>
  ) : null

export const Cabeza = ({ titulo, porque, alCerrar, children }: { titulo: ReactNode; porque?: string; alCerrar: () => void; children?: ReactNode }) => (
  <div className="sl-cabeza">
    <div className="min-w-0 flex-1">
      {titulo}
      {children}
      <Porque>{porque}</Porque>
    </div>
    <button type="button" className="a-redondo" aria-label="Cerrar" onClick={alCerrar}>
      <Ico icon={Cancel01Icon} size={18} />
    </button>
  </div>
)

export const atienden = () => MESEROS.map((m, i) => ({ value: String(i), label: m.corto }))

/** Sólo el nombre; si se repite en otro piso, también cuál piso. */
function dondeQueda(s: Seccion, secciones: readonly Seccion[], pisos: readonly Pestana[]) {
  const seRepite = secciones.some((x) => x.id !== s.id && x.nombre.localeCompare(s.nombre, 'es', { sensitivity: 'base' }) === 0)
  return seRepite && pisos.length > 1 ? `${s.nombre}, ${pisos.find((p) => p.id === s.pestana)?.nombre}` : s.nombre
}

export function FichaMesa({ mesa, secciones, pisos, porque, texto, al }: {
  mesa: Mesa
  secciones: readonly Seccion[]
  pisos: readonly Pestana[]
  porque?: string
  /** Lo que se está escribiendo sobre la mesa. */
  texto?: string
  al: { nombrar: () => void; sillas: (n: number) => void; forma: (f: Forma) => void; seccion: (id: string) => void; atiende: (mesero: number) => void; girar: () => void; duplicar: () => void; quitar: () => void; cerrar: () => void }
}) {
  const enUso = porQueNoSeQuita(mesa.n)
  /** Se intentó quitar: se dice abajo, donde ya estaba escrito. */
  const quisoQuitar = porque !== undefined && porque === enUso
  // Si lo escrito no se pudo guardar, la mesa sigue llamándose igual.
  const nombre = (!porque && texto?.trim()) || comoSeLlama(mesa)
  return (
    <div className="sl-ficha">
      <Cabeza
        porque={quisoQuitar ? undefined : porque}
        alCerrar={al.cerrar}
        titulo={
          <h2>
            <button type="button" className="sl-nombre" aria-label={`Cambiar el nombre: ${comoSeLlama(mesa)}`} onClick={al.nombrar}>
              {/^\d+$/.test(nombre) ? `Mesa ${nombre}` : nombre}
            </button>
          </h2>
        }
      />
      {mesa.forma !== 'banco' && (
        <Fila rotulo="Personas">
          <Contador etiqueta="Personas" valor={mesa.sillas} min={1} max={MAX_SILLAS} alCambiar={al.sillas} />
        </Fila>
      )}
      {mesa.forma !== 'banco' && (
        <Fila rotulo="Forma">
          <span role="radiogroup" aria-label="Forma" className="sl-figuras">
            {FORMAS.slice(0, 3).map((f) => (
              <button key={f.forma} type="button" role="radio" tabIndex={mesa.forma === f.forma ? 0 : -1} aria-checked={mesa.forma === f.forma} aria-label={f.dicho} className="sl-figura" data-forma={f.forma} onKeyDown={teclasRadio} onClick={() => mesa.forma !== f.forma && al.forma(f.forma)}>
                <i />
              </button>
            ))}
          </span>
        </Fila>
      )}
      <Fila rotulo="Sección">
        <Selector etiqueta="Sección" opciones={secciones.map((s) => ({ value: s.id, label: dondeQueda(s, secciones, pisos) }))} valor={mesa.zona} alCambiar={al.seccion} />
      </Fila>
      <Fila rotulo="Atiende">
        <Selector etiqueta="Quién atiende" opciones={atienden()} valor={String(mesa.mesero)} alCambiar={(v) => al.atiende(Number(v))} />
      </Fila>
      {enUso ? (
        <div className="sl-ocupada">
          <p key={String(quisoQuitar)} role={quisoQuitar ? 'alert' : undefined}>
            {enUso}
          </p>
          <Boton
            tono="secundario"
            talla="chico"
            onClick={() => {
              pedirMesa(mesa.n)
              navegar('mesas')
            }}
          >
            Ver la mesa
          </Boton>
        </div>
      ) : (
        <div className="sl-acciones">
          {mesa.forma === 'larga' && (
            <Accion icono={RotateClockwiseIcon} onClick={al.girar}>
              Girar
            </Accion>
          )}
          <Accion icono={Copy01Icon} onClick={al.duplicar}>
            Duplicar
          </Accion>
          <Accion icono={Delete02Icon} onClick={al.quitar}>
            Quitar
          </Accion>
        </div>
      )}
    </div>
  )
}

/** Lo que se acaba de quitar. Aquí queda el foco: a un toque de regresar. */
export const Quitada = ({ dicho, porque, alDeshacer }: { dicho: string; porque?: string; alDeshacer: () => void }) => (
  <div>
    <p className="sl-quitada">
      <span className="min-w-0">{dicho}</span>
      <button type="button" autoFocus onClick={alDeshacer}>
        Deshacer
      </button>
    </p>
    <Porque>{porque}</Porque>
  </div>
)
