import { ArrowRight01Icon, Delete02Icon, Undo02Icon, UserAdd01Icon, ViewIcon, ViewOffSlashIcon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { LARGO_PIN, ROLES, type Persona, type Rol } from '~/data/personal'
import { AHORA } from '~/data/restaurante'
import { momento } from '~/momentos'
import { altaPersona, bajaPersona, cambiarPin, devolverEquipo, duenoDelPin, equipoDeEjemplo, PUESTOS, reponerPersona, useEquipo } from '~/site/equipo'
import { usePersona } from '~/site/persona'
import { RUTAS, rutasDe } from '~/site/routes'

import { avisar } from '../aviso'
import { cx, Ico } from '../base'
import { Boton } from '../controles'
import { CAMPO, Teclado } from '../entradas'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'
import { Tarjeta } from '../tarjeta'

// El equipo, para la dueña: quién está en turno y desde cuándo, qué puesto tiene, qué pantallas ve y con qué PIN
// entra. Cambiar un PIN o dar de alta a alguien vale desde ese momento en la entrada (site/equipo.ts). El PIN es
// interfaz, no seguridad: el candado del laboratorio sigue siendo el de siempre.

const ROLES_ORDEN: readonly Rol[] = ['duena', 'caja', 'mesero', 'cocina']
/** Las pantallas de trabajo de un rol (sin la vitrina ni el inicio de muestra). */
const pantallasDe = (rol: Rol) =>
  rutasDe(rol)
    .filter((k) => RUTAS[k].grupo !== 'muestra')
    .map((k) => RUTAS[k].corto)

const tecleaPin = (pin: string, t: string) => (t === 'borrar' ? pin.slice(0, -1) : /^\d$/.test(t) && pin.length < LARGO_PIN ? pin + t : pin)

/** El PIN que se está poniendo: cuatro casillas con su dígito (lo teclea la dueña: se ve). */
function Casillas({ pin, mal }: { pin: string; mal?: boolean }) {
  return (
    <div role="img" aria-label={pin ? `PIN: ${pin.split('').join(' ')}` : 'PIN sin teclear'} className="flex gap-2.5">
      {Array.from({ length: LARGO_PIN }, (_, i) => (
        <span key={i} aria-hidden className={cx('a-hundido grid size-13 place-items-center rounded-control text-[1.625rem] font-light tabular-nums', mal && 'text-[var(--a-mal-texto)]')}>
          <span key={pin[i] ?? ''} className="a-cambia">
            {pin[i] ?? ''}
          </span>
        </span>
      ))}
    </div>
  )
}

/** Lo que hay que saber del PIN tecleado: si falta, si ya es de alguien, o si está bien. */
function estadoDelPin(pin: string, menos?: string) {
  if (pin.length < LARGO_PIN) return { bien: false, mal: false, dice: `Son ${LARGO_PIN} dígitos.` }
  const de = duenoDelPin(pin, menos)
  return de ? { bien: false, mal: true, dice: `Ese PIN ya es de ${de.corto}: cada quien el suyo.` } : { bien: true, mal: false, dice: 'Libre: nadie más lo usa.' }
}

function Ficha({ p, alCerrar, soyYo, lugar }: { p: Persona; alCerrar: () => void; soyYo: boolean; lugar: number }) {
  const [ve, setVe] = useState(false)
  const [cambia, setCambia] = useState(false)
  const [pin, setPin] = useState('')
  const e = estadoDelPin(pin, p.id)
  const mismo = pin === p.pin
  const guardar = () => {
    if (!e.bien || mismo) return
    const antes = p.pin
    if (!cambiarPin(p.id, pin)) return
    momento('autorizado')
    alCerrar()
    avisar({ titulo: `PIN nuevo para ${p.corto}`, detalle: 'Ya entra con él. El anterior dejó de servir', icono: ArrowRight01Icon, accion: { texto: 'Deshacer', alHacer: () => void cambiarPin(p.id, antes) } })
  }
  const baja = () => {
    const ida = bajaPersona(p.id)
    if (!ida) return void avisar({ titulo: 'Alguien de gerencia se tiene que quedar', detalle: 'Es quien autoriza descuentos y cancelaciones', tono: 'alerta' })
    momento('salir')
    alCerrar()
    avisar({ titulo: `${ida.corto} ya no está en el equipo`, detalle: 'Su PIN dejó de abrir', tono: 'alerta', icono: Delete02Icon, accion: { texto: 'Deshacer', alHacer: () => void reponerPersona(ida, lugar) } })
  }
  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        <div>
          <dt className="a-etiqueta">Puesto</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium">{p.puesto}</dd>
        </div>
        <div>
          <dt className="a-etiqueta">Hoy</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium tabular-nums">{p.entro ? `En turno desde las ${p.entro}` : 'Descansa'}</dd>
        </div>
        <div className="col-span-2">
          <dt className="a-etiqueta">Entra a</dt>
          <dd className="mt-1 text-[0.9375rem] font-medium text-pretty">{pantallasDe(p.rol).join(' · ')}</dd>
          {p.rol === 'duena' && <dd className="a-etiqueta mt-1 text-pretty">Con su PIN se autorizan descuentos grandes, cortesías y cancelaciones.</dd>}
        </div>
      </dl>

      <section aria-label="PIN" className="border-t border-raya pt-5">
        {!cambia ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div>
              <p className="a-etiqueta">PIN</p>
              <p className="mt-1 flex items-center gap-2">
                <span key={ve ? 'si' : 'no'} className="a-cambia text-[1.625rem] font-light tracking-[0.18em] tabular-nums" translate="no">
                  <span aria-hidden>{ve ? p.pin : '••••'}</span>
                  <span className="sr-only">{ve ? `PIN ${p.pin.split('').join(' ')}` : 'PIN oculto'}</span>
                </span>
                <button type="button" className="a-redondo" aria-pressed={ve} aria-label="Ver el PIN" onClick={() => setVe((v) => !v)}>
                  <Ico icon={ve ? ViewOffSlashIcon : ViewIcon} size={18} />
                </button>
              </p>
            </div>
            <Boton tono="secundario" onClick={() => setCambia(true)}>
              Cambiar PIN
            </Boton>
          </div>
        ) : (
          <div className="grid gap-4">
            <div>
              <p className="a-etiqueta">PIN nuevo de {p.corto}</p>
              <div className="mt-2">
                <Casillas pin={pin} mal={e.mal} />
              </div>
              <p className={cx('a-etiqueta mt-2', e.mal && 'text-[var(--a-mal-texto)]')} role="status">
                {mismo ? 'Es el que ya tiene.' : e.dice}
              </p>
            </div>
            <Teclado entero className="a-teclado-chico" etiqueta={`PIN nuevo de ${p.corto}`} alPulsar={(t) => setPin((x) => tecleaPin(x, t))} />
            <div className="flex justify-end gap-3">
              <Boton
                tono="fantasma"
                onClick={() => {
                  setCambia(false)
                  setPin('')
                }}
              >
                Dejar el de antes
              </Boton>
              <Boton disabled={!e.bien || mismo} onClick={guardar} data-sonido="ninguno">
                Guardar PIN
              </Boton>
            </div>
          </div>
        )}
      </section>

      {!cambia && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-raya pt-5">
          <p className="text-[0.875rem] text-suave">{soyYo ? 'Eres tú: no te puedes dar de baja.' : '¿Ya no trabaja aquí?'}</p>
          <Boton tono="fantasma" talla="chico" antes={Delete02Icon} disabled={soyYo} onClick={baja} data-sonido="ninguno">
            Dar de baja
          </Boton>
        </div>
      )}
    </div>
  )
}

const PUESTOS_ALTA: readonly string[] = ROLES_ORDEN.map((r) => PUESTOS[r])

function Alta({ alCerrar }: { alCerrar: () => void }) {
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [puesto, setPuesto] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const e = estadoDelPin(pin)
  const rol = ROLES_ORDEN.find((r) => PUESTOS[r] === puesto)
  const falta = nombre.trim().length < 2 ? 'Escribe su nombre' : !rol ? 'Elige su puesto' : !e.bien ? (e.mal ? 'Ese PIN ya se usa' : 'Ponle un PIN') : null
  const campoNombre = useRef<HTMLInputElement>(null)
  const puestos = useRef<HTMLDivElement>(null)
  const teclas = useRef<HTMLDivElement>(null)
  const agregar = () => {
    // Con algo faltante no se agrega: el foco va a lo primero que falta (el nombre, el puesto elegido o la primera tecla).
    if (falta || !rol) {
      if (nombre.trim().length < 2) return campoNombre.current?.focus()
      const destino = !rol ? puestos.current?.querySelector<HTMLElement>('[tabindex="0"]') : teclas.current?.querySelector<HTMLElement>('button')
      return destino?.focus()
    }
    const nuevo = altaPersona({ nombre, rol, pin })
    if (!nuevo) return
    momento('entraTurno')
    alCerrar()
    avisar({ titulo: `${nombre.trim().split(' ')[0]} ya es del equipo`, detalle: `${PUESTOS[rol]} · entra con el PIN ${pin}`, icono: UserAdd01Icon, accion: { texto: 'Deshacer', alHacer: () => void bajaPersona(nuevo) } })
  }
  return (
    <form
      className="grid gap-5"
      onSubmit={(ev) => {
        ev.preventDefault()
        agregar()
      }}
    >
      <div>
        <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
          Nombre
        </label>
        <input ref={campoNombre} id={`${id}-n`} type="text" name="persona" autoComplete="off" spellCheck={false} value={nombre} maxLength={40} onChange={(ev) => setNombre(ev.target.value)} placeholder="Nombre y apellido…" className={cx(CAMPO, 'mt-2')} />
      </div>
      <div ref={puestos}>
        <Motivos titulo="Puesto" opciones={PUESTOS_ALTA} valor={puesto} alElegir={setPuesto} />
        <p className="a-etiqueta mt-2 text-pretty" role="status">
          {rol ? `Entra a ${pantallasDe(rol).join(' · ')}.` : 'El puesto decide qué pantallas ve al entrar.'}
        </p>
      </div>
      <div>
        <p className="text-[0.9375rem] font-medium">PIN para entrar</p>
        <div className="mt-2">
          <Casillas pin={pin} mal={e.mal} />
        </div>
        <p className={cx('a-etiqueta mt-2', e.mal && 'text-[var(--a-mal-texto)]')} role="status">
          {e.dice}
        </p>
      </div>
      <div ref={teclas}>
        <Teclado entero className="a-teclado-chico" etiqueta="PIN de la persona nueva" alPulsar={(t) => setPin((x) => tecleaPin(x, t))} />
      </div>
      <div className="flex justify-end">
        <p className="sr-only" role="status">
          {falta ?? ''}
        </p>
        <Boton icono={UserAdd01Icon} aria-disabled={falta !== null} onClick={agregar} data-sonido="ninguno">
          {falta ?? 'Agregar al equipo'}
        </Boton>
      </div>
    </form>
  )
}

function Fila({ p, soyYo, alAbrir }: { p: Persona; soyYo: boolean; alAbrir: () => void }) {
  return (
    <li>
      <button type="button" onClick={alAbrir} aria-haspopup="dialog" className="a-fila-toca press -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-control px-2 py-3 text-left outline-offset-2">
        <span aria-hidden className={cx('grid size-10 shrink-0 place-items-center rounded-full text-[0.75rem] font-semibold', soyYo ? 'bg-tinta text-papel' : 'bg-hundido text-suave')}>
          {p.iniciales}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.9375rem] font-medium">
            {p.nombre}
            {soyYo && <span className="font-normal text-suave"> · tú</span>}
          </span>
          <span className="a-etiqueta block tabular-nums">
            {p.puesto}
            {p.entro ? ` · desde las ${p.entro}` : ''}
          </span>
        </span>
        <span className="shrink-0 text-[0.875rem] tracking-[0.18em] text-suave" aria-hidden>
          ••••
        </span>
        <Ico icon={ArrowRight01Icon} size={16} className="shrink-0 text-tenue" />
      </button>
    </li>
  )
}

type Abierta = { que: 'ficha'; id: string } | { que: 'alta' } | null

export function Equipo() {
  const equipo = useEquipo()
  const yo = usePersona()
  const enTurno = equipo.filter((p) => p.entro)
  const descansan = equipo.filter((p) => !p.entro)
  const [abierta, setAbierta] = useState<Abierta>(null)
  const [vista, setVista] = useState<Abierta>(null)
  useEffect(() => {
    if (abierta) setVista(abierta)
  }, [abierta])
  const persona = vista?.que === 'ficha' ? equipo.find((p) => p.id === vista.id) : undefined
  const cerrar = () => setAbierta(null)
  const fila = (p: Persona) => <Fila key={p.id} p={p} soyYo={p.id === yo?.id} alAbrir={() => setAbierta({ que: 'ficha', id: p.id })} />

  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-7" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="a-etiqueta">En turno ahora</h2>
            <p className="mt-1 text-[0.9375rem] tabular-nums">
              <span className="font-medium">{enTurno.length === 1 ? '1 persona' : `${enTurno.length} personas`}</span>
              <span className="text-suave"> · son las {AHORA.texto}</span>
            </p>
          </div>
          <Boton antes={UserAdd01Icon} onClick={() => setAbierta({ que: 'alta' })} aria-haspopup="dialog">
            Nueva persona
          </Boton>
        </div>
        <ul className="mt-3 divide-y divide-raya">{enTurno.map(fila)}</ul>
        {descansan.length > 0 && (
          <>
            <h3 className="a-etiqueta mt-6 border-t border-raya pt-5">Hoy no están</h3>
            <ul className="mt-1 divide-y divide-raya">{descansan.map(fila)}</ul>
          </>
        )}
      </Tarjeta>

      <Tarjeta i={2} hueco="lg:col-span-5" className="p-6 sm:p-7">
        <h2 className="a-etiqueta">Quién entra a qué</h2>
        <p className="mt-2 text-[0.875rem] text-pretty text-suave">Cada quien teclea su PIN y llega a lo suyo: el puesto decide qué pantallas ve.</p>
        <dl className="mt-4 divide-y divide-raya">
          {ROLES_ORDEN.map((r) => (
            <div key={r} className="grid grid-cols-[6.5rem_1fr] gap-x-4 py-3">
              <dt className="text-[0.9375rem] font-medium">{ROLES[r].nombre}</dt>
              <dd>
                <span className="block text-[0.9375rem] text-pretty">{pantallasDe(r).join(' · ')}</span>
                <span className="a-etiqueta block tabular-nums">{(() => {
                  const n = equipo.filter((p) => p.rol === r).length
                  return n === 1 ? '1 persona' : `${n} personas`
                })()}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-raya pt-5">
          <p className="min-w-0 flex-1 basis-[12rem] text-[0.875rem] text-pretty text-suave">Los PIN de este equipo son de prueba. Si los cambiaste y quieres los de siempre:</p>
          <Boton
            tono="secundario"
            talla="chico"
            onClick={() => {
              const antes = equipo
              equipoDeEjemplo()
              avisar({
                titulo: 'Volvió el equipo de ejemplo',
                detalle: 'Los PIN de prueba son los de siempre',
                accion: {
                  texto: 'Deshacer',
                  alHacer: () => {
                    devolverEquipo(antes)
                    avisar({ titulo: 'El equipo quedó como estaba', detalle: 'Con sus PIN, altas y bajas', icono: Undo02Icon })
                  },
                },
              })
            }}
          >
            Equipo de ejemplo
          </Boton>
        </div>
      </Tarjeta>

      <Hoja abierta={abierta !== null} alCerrar={cerrar} titulo={vista?.que === 'alta' ? 'Nueva persona' : (persona?.nombre ?? 'Persona')} nota={vista?.que === 'alta' ? 'Con su PIN entra desde hoy.' : undefined}>
        {vista?.que === 'alta' ? <Alta key={String(abierta !== null)} alCerrar={cerrar} /> : persona ? <Ficha key={`${persona.id}-${abierta !== null}`} p={persona} alCerrar={cerrar} soyYo={persona.id === yo?.id} lugar={equipo.indexOf(persona)} /> : null}
      </Hoja>
    </div>
  )
}
