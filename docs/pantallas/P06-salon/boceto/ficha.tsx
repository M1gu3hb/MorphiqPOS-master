import { Add01Icon, ArrowRight01Icon, Cancel01Icon, Copy01Icon, Delete02Icon, RotateClockwiseIcon } from '@hugeicons/core-free-icons'
import { useState, type PointerEvent, type ReactNode } from 'react'

import { MESEROS } from '~/data/restaurante'
import type { Forma, Mesa as MesaDeHoy } from '~/data/salon'
import { Enlace } from '~/site/router'
import { cx, Ico, vars, type IconoDe } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Contador, FilaInterruptor, Interruptor } from '~/ui/entradas'
import { Selector } from '~/ui/menus'
import { MesaObjeto } from '~/ui/mesa'

import { nuevaMesa, type Mesa } from './acomodo'
import { comoSeLlama, conCuenta, type Pestana, type Seccion } from './salon'

// P06 · La columna: arriba con qué se agrega, abajo lo de la mesa o la sección que se tocó.

const FORMAS: readonly { forma: Forma; sillas: number; dicho: string }[] = [
  { forma: 'redonda', sillas: 4, dicho: 'Mesa redonda' },
  { forma: 'cuadrada', sillas: 4, dicho: 'Mesa cuadrada' },
  { forma: 'larga', sillas: 6, dicho: 'Mesa larga' },
  { forma: 'banco', sillas: 1, dicho: 'Banco de barra' },
]
const MUESTRAS = FORMAS.map((f, i) => ({ ...f, mesa: nuevaMesa(-1 - i, 'salon', f.forma, f.sillas) as unknown as MesaDeHoy }))
const mesasDe = (n: number, barra?: boolean) => (n === 0 ? 'Sin mesas' : `${n} ${barra ? 'banco' : 'mesa'}${n === 1 ? '' : 's'}`)

/** Las cuatro formas, a la medida del plano: se tocan para que caigan solas o se arrastran a su lugar. */
export function Charola({ alAnadir, enMano, alArrastrar }: { alAnadir: (cual?: { forma: Forma; sillas: number }) => void; enMano?: Forma; alArrastrar?: (e: PointerEvent, f: { forma: Forma; sillas: number }) => void }) {
  return (
    <div className="sl-charola">
      <div className="sl-formas">
        {MUESTRAS.map(({ mesa, forma, sillas, dicho }) => (
          <span key={forma} className="sl-forma" data-en-mano={enMano === forma ? '' : undefined} onPointerDown={(e) => alArrastrar?.(e, { forma, sillas })}>
            <MesaObjeto mesa={{ ...mesa, nombre: ' ' }} alElegir={() => alAnadir({ forma, sillas })} />
            <span className="sr-only">{dicho}</span>
          </span>
        ))}
      </div>
      <Boton className="sl-anade w-full justify-center" antes={Add01Icon} onClick={() => alAnadir()}>
        Añadir mesa
      </Boton>
    </div>
  )
}

const Fila = ({ rotulo, className, children }: { rotulo: string; className?: string; children: ReactNode }) => (
  <div className={cx('sl-fila', className)}>
    <span className="a-etiqueta">{rotulo}</span>
    {children}
  </div>
)

const Accion = ({ icono, onClick, children }: { icono: IconoDe; onClick?: () => void; children: ReactNode }) => (
  <button type="button" className="sl-accion" onClick={onClick}>
    <Ico icon={icono} size={18} />
    {children}
  </button>
)

const Cabeza = ({ titulo, alCerrar, children }: { titulo: ReactNode; alCerrar: () => void; children?: ReactNode }) => (
  <div className="sl-cabeza">
    <div className="min-w-0 flex-1">
      {titulo}
      {children}
    </div>
    <button type="button" className="a-redondo" aria-label="Cerrar" onClick={alCerrar}>
      <Ico icon={Cancel01Icon} size={18} />
    </button>
  </div>
)

export function FichaMesa({ mesa, secciones, choca, dondeChoca, escribe, alNombrar, alCambiar, alSeccion, alForma, alGirar, alDuplicar, alQuitar, alCerrar }: { mesa: Mesa; secciones: readonly Seccion[]; choca?: Mesa; dondeChoca?: string; escribe?: string; alNombrar: () => void; alCambiar: (m: Partial<Mesa>) => void; alSeccion: (id: string) => void; alForma: (f: Forma) => void; alGirar: () => void; alDuplicar: () => void; alQuitar: () => void; alCerrar: () => void }) {
  const ocupada = conCuenta(mesa)
  return (
    <div className="sl-ficha">
      <Cabeza
        alCerrar={alCerrar}
        titulo={
          <h2>
            <button type="button" className="sl-nombre" onClick={alNombrar} aria-label={`Cambiar el nombre: ${comoSeLlama(mesa)}`}>
              {mesa.nombre || (escribe && !choca) ? '' : 'Mesa '}
              {escribe && !choca ? escribe : comoSeLlama(mesa)}
            </button>
          </h2>
        }
      >
        {choca && (
          <p role="alert" className="sl-aviso">
            La {comoSeLlama(choca)} ya está en {dondeChoca}.
          </p>
        )}
      </Cabeza>
      <Fila rotulo="Personas" className="sl-fila-personas">
        <Contador etiqueta="Personas" valor={mesa.sillas} min={1} max={12} alCambiar={(sillas) => alCambiar({ sillas })} />
      </Fila>
      {mesa.forma !== 'banco' && (
        <Fila rotulo="Forma" className="sl-fila-forma">
          <span role="radiogroup" aria-label="Forma" className="sl-figuras">
            {FORMAS.slice(0, 3).map((f) => (
              <button key={f.forma} type="button" role="radio" aria-checked={mesa.forma === f.forma} aria-label={f.dicho} className="sl-figura" data-forma={f.forma} onClick={() => alForma(f.forma)}>
                <i />
              </button>
            ))}
          </span>
        </Fila>
      )}
      <Fila rotulo="Sección">
        <Selector etiqueta="Sección" opciones={secciones.map((s) => ({ value: s.id, label: s.nombre }))} valor={mesa.zona} alCambiar={alSeccion} />
      </Fila>
      <Fila rotulo="Atiende">
        <Selector etiqueta="Quién atiende" opciones={MESEROS.map((m, i) => ({ value: String(i), label: m.corto }))} valor={String(mesa.mesero)} alCambiar={(v) => alCambiar({ mesero: Number(v) })} />
      </Fila>
      {ocupada ? (
        <div className="sl-ocupada">
          <p>
            {mesa.comensales > 0 ? 'Tiene la cuenta abierta. Se quita cuando la cobres.' : 'Está en uso. Se quita cuando quede libre.'}
          </p>
          <Enlace a="mesas" className="a-boton" data-tono="secundario" data-talla="chico">
            <span className="a-boton-contenido">Ver la mesa</span>
          </Enlace>
        </div>
      ) : (
        <div className="sl-acciones">
          {mesa.forma === 'larga' && (
            <Accion icono={RotateClockwiseIcon} onClick={alGirar}>
              Girar
            </Accion>
          )}
          <Accion icono={Copy01Icon} onClick={alDuplicar}>
            Duplicar
          </Accion>
          <Accion icono={Delete02Icon} onClick={alQuitar}>
            Quitar
          </Accion>
        </div>
      )}
    </div>
  )
}

export function FichaSeccion({ seccion, mesas, pestanas, sola, alPestana, alEncender, alCerrar }: { seccion: Seccion; mesas: readonly Mesa[]; pestanas: readonly Pestana[]; sola: boolean; alPestana: (id: string) => void; alEncender: (v: boolean) => void; alCerrar: () => void }) {
  const [atiende, setAtiende] = useState('1')
  return (
    <div className="sl-ficha">
      <Cabeza
        alCerrar={alCerrar}
        titulo={
          <h2>
            <button type="button" className="sl-nombre">
              {seccion.nombre}
            </button>
          </h2>
        }
      >
        <p className="a-etiqueta mt-2">{mesasDe(mesas.length, seccion.barra)}</p>
      </Cabeza>
      <Fila rotulo="Atiende">
        <Selector etiqueta="Quién atiende la sección" opciones={[{ value: 'varios', label: 'Varios' }, ...MESEROS.map((m, i) => ({ value: String(i), label: m.corto }))]} valor={atiende} alCambiar={setAtiende} />
      </Fila>
      <Fila rotulo="Pestaña">
        <Selector etiqueta="Pestaña" opciones={[...pestanas.map((p) => ({ value: p.id, label: p.nombre })), ...(sola ? [] : [{ value: 'suya', label: 'La suya' }])]} valor={seccion.pestana} alCambiar={alPestana} />
      </Fila>
      <Fila rotulo="Abierta">
        <Interruptor etiqueta={`${seccion.nombre} abierta`} activo={!seccion.apagada} alCambiar={alEncender} />
      </Fila>
      <div className="sl-acciones">
        <Accion icono={Delete02Icon}>Quitar</Accion>
      </div>
    </div>
  )
}

/** Nada elegido: las secciones de esta pestaña. */
export function Secciones({ secciones, mesas, alElegir, alEncender, alNueva, reglas, alReglas }: { secciones: readonly Seccion[]; mesas: readonly Mesa[]; alElegir: (id: string) => void; alEncender: (id: string, v: boolean) => void; alNueva: () => void; reglas: boolean; alReglas: (v: boolean) => void }) {
  const [aparta, setAparta] = useState(30)
  const [espera, setEspera] = useState(15)
  const [ajenas, setAjenas] = useState(false)
  if (reglas) {
    return (
      <div className="sl-ficha">
        <Cabeza titulo={<h2 className="sl-titulo">Reservas y meseros</h2>} alCerrar={() => alReglas(false)} />
        <Fila rotulo="Aparta la mesa antes">
          <Minutos etiqueta="Minutos que se aparta antes" valor={aparta} alCambiar={setAparta} />
        </Fila>
        <Fila rotulo="Espera si no llegan">
          <Minutos etiqueta="Minutos de tolerancia" valor={espera} alCambiar={setEspera} />
        </Fila>
        <div className="sl-raya" />
        <FilaInterruptor titulo="Mover cuentas de otros meseros" activo={ajenas} alCambiar={setAjenas} />
      </div>
    )
  }
  return (
    <div className="sl-ficha">
      <h2 className="a-etiqueta">Secciones</h2>
      <ul className="sl-lista">
        {secciones.map((s) => (
          <li key={s.id}>
            <button type="button" className="sl-lista-boton" onClick={() => alElegir(s.id)}>
              <span>{s.nombre}</span>
              <span className="a-etiqueta">{mesasDe(mesas.filter((m) => m.zona === s.id).length, s.barra)}</span>
            </button>
            <Interruptor etiqueta={`${s.nombre} abierta`} activo={!s.apagada} alCambiar={(v) => alEncender(s.id, v)} />
          </li>
        ))}
      </ul>
      <button type="button" className="sl-renglon" onClick={alNueva}>
        <Ico icon={Add01Icon} size={18} />
        Sección
      </button>
      <div className="sl-raya" />
      <button type="button" className="sl-renglon" data-lleva="" onClick={() => alReglas(true)}>
        Reservas y meseros
        <Ico icon={ArrowRight01Icon} size={17} />
      </button>
    </div>
  )
}

const Minutos = ({ etiqueta, valor, alCambiar }: { etiqueta: string; valor: number; alCambiar: (v: number) => void }) => (
  <span className="sl-minutos" style={vars({})}>
    <Contador etiqueta={etiqueta} valor={valor} min={0} max={120} alCambiar={(v) => alCambiar(valor + Math.sign(v - valor) * 5)} />
    <span className="a-etiqueta">min</span>
  </span>
)

export const Quitada = ({ nombre, alDeshacer }: { nombre: string; alDeshacer: () => void }) => (
  <p className="sl-quitada" role="status">
    {nombre} quitada
    <button type="button" onClick={alDeshacer}>
      Deshacer
    </button>
  </p>
)
