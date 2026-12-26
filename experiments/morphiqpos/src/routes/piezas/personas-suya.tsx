import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { LARGO_PIN } from '~/data/personal'
import { antesDe, DADOS, enElMenu, PUESTOS_DADOS, seDa, type Hace } from '~/data/puestos-del-equipo'
import { MOTOR } from '~/site/datos/encendido'
import { useEnLinea } from '~/site/idavuelta'
import { pedirLugar } from '~/site/lugar'
import { useEfectivo } from '~/site/prefs'
import { navegar } from '~/site/router'
import { cx, Ico, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Selector } from '~/ui/menus'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { Enlazado } from './cajas-cifra'
import { loQueAbre, type Estado, type NoSePudo } from './personas-estado'
import { Acomoda, Relevo, useRelevo } from './personas-relevo'

// LA PERSONA: en dónde está, bien grande; debajo, su puesto, su nombre, su PIN y hasta dónde llega sola.

const EN_CAJAS: readonly Hace['lugar'][] = ['retiros', 'cancela']
/** A cambiar esa regla, donde vive. */
function irA(lugar: Hace['lugar']) {
  pedirLugar(lugar)
  navegar(EN_CAJAS.includes(lugar) ? 'cajas' : 'ventas-y-cobro')
}

/** Un renglón y, debajo de su nombre, por qué no se pudo. */
function Renglon({ e: { nota }, cual, dice, className, children }: { e: Estado; cual: NoSePudo['en']; dice: string; className?: string; children: ReactNode }) {
  const no = nota?.tipo === 'no' && nota.en === cual ? nota : undefined
  return (
    <div className={cx('ps-renglon', className)} data-tiembla={no ? no.vez % 2 : undefined}>
      <span>
        <span aria-hidden>{dice}</span>
        {no && (
          <Relevo en="small" key={no.vez} role="alert">
            {no.porque}
          </Relevo>
        )}
      </span>
      {children}
    </div>
  )
}

/** Se escribe y se guarda al salir de él. */
function SuNombre({ e }: { e: Estado }) {
  const { persona, al } = e
  const campo = useRelevo<HTMLInputElement>()
  const [escrito, setEscrito] = useState<string | null>(null)
  /** Como estaba al empezar: si se dejó igual no se manda, aunque mientras tanto lo haya cambiado otra persona. */
  const era = useRef(persona.nombre)
  const guarda = () => {
    if (escrito === null) return
    // Se queda escrito mientras contesta.
    const ya = () => setEscrito((e) => (e === escrito ? null : e))
    if ([persona.nombre, era.current].includes(escrito.trim())) return ya()
    void al.nombre(escrito).then(ya)
  }
  const alSalir = useRef(guarda)
  alSalir.current = guarda
  useEffect(() => () => alSalir.current(), [])
  return (
    <Renglon e={e} cual="nombre" dice="Nombre">
      <input
        ref={campo}
        className={cx('ps-nombre', persona.seCambia && 'a-hundido')}
        aria-label="Nombre"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        maxLength={40}
        // Quien no la puede cambiar sólo lo lee.
        readOnly={!persona.seCambia}
        value={escrito ?? persona.nombre}
        onFocus={() => (era.current = persona.nombre)}
        onChange={(x) => {
          al.callar()
          setEscrito(x.target.value)
        }}
        onBlur={guarda}
        onKeyDown={(x) => {
          if (x.key === 'Enter') guarda()
          else if (x.key === 'Escape') setEscrito(null)
        }}
      />
    </Renglon>
  )
}

/** El que se acaba de dar: se puede escribir otro encima. */
function OtroPin({ e, pin }: { e: Estado; pin: string }) {
  const campo = useRelevo<HTMLInputElement>()
  const [escrito, setEscrito] = useState(pin)
  useEffect(() => setEscrito(pin), [pin])
  // Lleno no recibe más números: queda escogido y el siguiente que se teclea lo reemplaza.
  const escoge = () => campo.current?.select()
  const escribe = async (v: string) => {
    if (!/^\d*$/.test(v) || v.length > LARGO_PIN) return
    e.al.callar()
    setEscrito(v)
    if (v.length < LARGO_PIN || v === pin) return
    await e.al.otroPin(v)
    escoge()
  }
  return <input ref={campo} className="ps-digitos a-hundido" aria-label="Su PIN nuevo" inputMode="numeric" autoComplete="off" value={escrito} onFocus={escoge} onClick={escoge} onChange={(x) => void escribe(x.target.value)} />
}

/** Tapado, a la vista, o recién dado. */
function SuPin({ e }: { e: Estado }) {
  const { persona, vista, vivas, al } = e
  const dice = vista?.pin ?? (persona.conPin ? '••••' : 'Sin PIN')
  return (
    <Renglon e={e} cual="pin" dice="PIN" className="ps-pin">
      {vista?.nuevo ? (
        <OtroPin e={e} pin={vista.pin} />
      ) : (
        <Relevo en="span" key={dice} className="ps-digitos" aria-label={vista ? undefined : persona.conPin ? 'Tapado' : 'Sin PIN'} role={vista ? undefined : 'img'}>
          {dice}
        </Relevo>
      )}
      <span className="ps-hace">
        {vista && !vista.nuevo && (
          <Relevo en="span" key="tapar">
            <Enlazado alTocar={al.tapa}>Tapar</Enlazado>
          </Relevo>
        )}
        {!vista && vivas.veoPin && persona.seCambia && persona.conPin && (
          <Relevo en="span" key="ver">
            <Enlazado alTocar={() => void al.verPin()}>Ver</Enlazado>
          </Relevo>
        )}
        {persona.seCambia && <Enlazado alTocar={() => void al.otroPin()}>{persona.conPin ? 'Cambiar' : 'Darle uno'}</Enlazado>}
      </span>
    </Renglon>
  )
}

/** A dónde se cambia esa regla. */
function Regla({ h }: { h: Hace }) {
  const regla = useRelevo<HTMLButtonElement>()
  return (
    <button ref={regla} type="button" className="ps-regla" onClick={() => irA(h.lugar)}>
      <span>{h.que}</span>
      <Relevo en="span" key={h.cuanto}>
        {h.cuanto}
      </Relevo>
      <Ico icon={ArrowRight01Icon} size={17} />
    </button>
  )
}

/** Con el motor nada queda formado: un PIN o una baja se hacen con el servidor enfrente. */
const SIN_CONEXION = MOTOR ? 'Sin conexión. Los cambios se hacen cuando vuelva.' : 'Sin conexión. Se guarda al volver.'
/** Lo que pasó con lo último que se hizo. */
export function LaNota({ e: { nota, vivas, tarda, al } }: { e: Estado }) {
  const enLinea = useEnLinea()
  const no = nota?.tipo === 'no' && (nota.en === 'cifra' || nota.en === 'guardar') ? nota : null
  if (no || !vivas.guardado) {
    return (
      <Relevo key="no" className="ac-nota ps-nota" data-tiembla={no ? no.vez % 2 : undefined}>
        <b role="alert" key={no?.vez}>
          {no?.porque ?? 'No se guardó.'}
        </b>{' '}
        {!vivas.guardado && (
          <Enlazado key="reintentar" alTocar={() => void al.reintentar()}>
            Reintentar
          </Enlazado>
        )}
      </Relevo>
    )
  }
  if (tarda && enLinea) {
    return (
      <Relevo key="guardando" className="ac-nota ps-nota">
        <span role="status">Guardando…</span>
      </Relevo>
    )
  }
  const guardado = nota?.tipo === 'guardado' ? nota : null
  if (enLinea && !guardado) return null
  const dice = enLinea ? (guardado?.dice ?? 'Guardado') : SIN_CONEXION
  return (
    <Relevo key={dice} className="ac-nota ps-nota">
      <span>{dice}</span> {guardado && vivas.puedeDeshacer && <Enlazado alTocar={() => void al.deshacer()}>Deshacer</Enlazado>}
    </Relevo>
  )
}

function Puesto({ e }: { e: Estado }) {
  const { persona, nueva, vivas, al } = e
  const valor = nueva?.puesto ?? persona.puesto
  // El que tiene siempre se ve, aunque quien mira no lo pueda dar.
  const opciones = [...(seDa(valor) ? [] : [valor]), ...PUESTOS_DADOS.filter((p) => p === valor || vivas.doy.includes(p))].map((p) => ({ value: p, label: enElMenu(p) }))
  if (!nueva && (persona.esYo || !persona.seCambia)) return null
  const menu = <Selector etiqueta={nueva ? 'En dónde va a estar' : `En dónde está ${persona.corto}`} opciones={opciones} valor={valor} alCambiar={(p) => void al.puesto(p)} />
  return <Relevo>{menu}</Relevo>
}

/** Alguien nuevo: su nombre y ya. El puesto viene puesto y el PIN se da solo. */
function LaNueva({ e, nombre }: { e: Estado; nombre: string }) {
  const { abre, al } = e
  const dice = loQueAbre(abre)
  return (
    <div className="ac-dice ps-dice">
      <form
        onSubmit={(x) => {
          x.preventDefault()
          void al.anadir()
        }}
      >
        <label className="ac-antes" htmlFor="ps-como">
          ¿Cómo se llama?
        </label>
        <input id="ps-como" aria-label="¿Cómo se llama?" className="ps-como a-hundido" autoComplete="off" spellCheck={false} enterKeyHint="done" maxLength={40} value={nombre} onChange={(x) => al.escribir(x.target.value)} />
        <div className="ac-pie">
          <Puesto e={e} />
        </div>
        <Relevo key={dice} className="ps-abre">
          {dice}
        </Relevo>
        <div className="ps-botones">
          <Boton type="submit">Añadir</Boton>
          <Enlazado alTocar={al.dejar}>Dejarlo</Enlazado>
        </div>
      </form>
      <LaNota e={e} />
    </div>
  )
}

/** En dónde está, bien grande. El menú de su puesto se queda en su lugar: sólo se releva lo escrito. */
function EnDonde({ e }: { e: Estado }) {
  const { persona, abre } = e
  const { lugar } = DADOS[persona.puesto]
  const antes = antesDe(persona.corto, persona.puesto)
  const dice = loQueAbre(abre)
  return (
    <Suelta i={1} className="ac-dice ps-dice">
      <p className="sr-only" role="status">{`${antes} ${lugar}. ${dice}`}</p>
      <Relevo key={`${persona.id} ${persona.puesto}`} aria-hidden>
        <p className="ac-antes">{antes}</p>
        <div className="ac-grande ac-palabra" style={vars({ '--letras': lugar.length })}>
          {lugar}
        </div>
        <p className="ps-abre">{dice}</p>
      </Relevo>
      <div className="ac-pie">
        <Puesto e={e} />
      </div>
      <LaNota e={e} />
    </Suelta>
  )
}

/** Su nombre, su PIN y hasta dónde llega sola. El vidrio es el mismo para todos: al elegir a otra persona sólo cambia lo de adentro. */
function LoSuyo({ e }: { e: Estado }) {
  const { persona, hace, al } = e
  const { comandaLiquida } = useEfectivo()
  return (
    <Tarjeta i={2} hueco="ps-suyo" className="cj-reglas ps-reglas" vidrio={comandaLiquida}>
      <Acomoda className="ps-renglones">
        <SuNombre key={persona.id} e={e} />
        <SuPin key="pin" e={e} />
        {hace.map((h) => (
          <Regla key={h.id} h={h} />
        ))}
        {!persona.esYo && persona.seCambia && (
          <Relevo key="baja" className="ps-renglon ps-baja">
            <Enlazado alTocar={() => void al.baja()}>Dar de baja</Enlazado>
          </Relevo>
        )}
      </Acomoda>
    </Tarjeta>
  )
}

export function Suya({ e }: { e: Estado }) {
  const { nueva } = e
  return (
    <>
      <Acomoda className="ps-responde">
        {nueva ? (
          <Relevo key="nueva">
            <LaNueva e={e} nombre={nueva.nombre} />
          </Relevo>
        ) : (
          <Relevo key="suya">
            <EnDonde e={e} />
          </Relevo>
        )}
      </Acomoda>
      <Acomoda className="ps-lo-suyo">
        {!nueva && (
          <Relevo>
            <LoSuyo e={e} />
          </Relevo>
        )}
      </Acomoda>
    </>
  )
}
