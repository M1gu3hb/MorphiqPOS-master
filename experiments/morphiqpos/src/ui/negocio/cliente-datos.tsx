import { Tick02Icon, UserAdd01Icon } from '@hugeicons/core-free-icons'
import { useId, useRef, useState } from 'react'

import { comoTelefono, type Cliente } from '~/data/clientes'
import { momento } from '~/momentos'
import { conElMotor, type DatosDeCliente } from '~/site/datos/clientes'
import { altaCliente } from '~/site/sesion'

import { avisar } from '../aviso'
import { cx } from '../base'
import { Boton } from '../controles'
import { YaEsCliente } from '../cuenta/ya-es-cliente'
import { CAMPO } from '../entradas'
import { Estado } from '../estado'

// EL NOMBRE Y EL TELÉFONO DE UN CLIENTE: darlo de alta o, con el motor, corregirlo. Si ese teléfono ya es de otro, se dice de quién y
// se decide ahí: ver su ficha, unirlas o dejar las dos.

const LO_MAS_DE_UNA_NOTA = 1000
/** `c`: a quién se corrige. `alTerminar`: con un id, sigue en la ficha de ése. */
export function DatosDelCliente({ c, sugerido = '', alTerminar }: { c?: Cliente; sugerido?: string; alTerminar: (id?: string) => void }) {
  const id = useId()
  const soloNumeros = /^[\d\s]+$/.test(sugerido)
  const [nombre, setNombre] = useState(c ? c.nombre : soloNumeros ? '' : sugerido.trim())
  const [telefono, setTelefono] = useState(c ? c.telefono : soloNumeros ? sugerido.trim() : '')
  const [nota, setNota] = useState(c?.nota ?? '')
  const [yaEs, setYaEs] = useState<Cliente | null>(null)
  const [no, setNo] = useState('')
  const [va, setVa] = useState(false)
  const telefonoBien = telefono.replace(/\D/g, '').length === 10
  // Al corregirlo se le puede quitar.
  const falta = nombre.trim().length < 2 ? 'Escribe su nombre' : !telefonoBien && !(c && !telefono.trim()) ? 'Faltan dígitos del teléfono' : null
  const campoNombre = useRef<HTMLInputElement>(null)
  const campoTelefono = useRef<HTMLInputElement>(null)

  const pedir = async (hacer: () => ReturnType<NonNullable<typeof conElMotor>['altaCliente']>, luego: () => void) => {
    if (va) return
    setVa(true)
    setNo('')
    const r = await hacer()
    setVa(false)
    if (r.ok) return luego()
    momento('atencion')
    if (r.yaEs) setYaEs(r.yaEs)
    else setNo(r.porque)
  }
  const guardar = (aparte = false) => {
    // Con algo faltante no se guarda: el foco va al primer campo que falta.
    if (falta) return (nombre.trim().length < 2 ? campoNombre : campoTelefono).current?.focus()
    const datos = { nombre: nombre.trim(), telefono: comoTelefono(telefono) }
    if (c) return corregir(c, datos, aparte)
    const yaEsta = () => {
      momento('agregar')
      alTerminar()
      avisar({ titulo: `${nombre.trim()} ya es cliente`, detalle: 'En Cobrar ya se le puede poner la cuenta a su nombre', icono: UserAdd01Icon })
    }
    if (conElMotor) return void pedir(() => conElMotor!.altaCliente(datos, aparte), yaEsta)
    altaCliente(datos)
    yaEsta()
  }
  /** Sólo se manda lo que cambió. */
  const corregir = ({ id: suyo, ...antes }: Cliente, { nombre: otro, telefono: nuevo }: DatosDeCliente, aparte: boolean) => {
    const cambio = { ...(otro !== antes.nombre && { nombre: otro }), ...(nuevo !== antes.telefono && { telefono: nuevo }), ...(nota.trim() !== (antes.nota ?? '') && { nota: nota.trim() }) }
    if (!Object.keys(cambio).length) return alTerminar(suyo)
    void pedir(() => conElMotor!.corregirCliente(suyo, cambio, aparte), () => {
      momento('opcion')
      alTerminar(suyo)
      avisar({ titulo: 'Se corrigió su ficha', icono: Tick02Icon })
    })
  }
  /** Queda la que ya tenía ese teléfono, con las visitas de las dos. */
  const unir = (queda: Cliente, seVa: Cliente) =>
    void pedir(() => conElMotor!.unirClientes(queda.id, seVa.id), () => {
      momento('unir')
      alTerminar(queda.id)
      avisar({ titulo: 'Las dos fichas ya son una', detalle: `Las visitas quedaron con ${queda.nombre}` })
    })

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!yaEs) guardar()
      }}
    >
      <div>
        <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
          Nombre
        </label>
        <input ref={campoNombre} id={`${id}-n`} type="text" name="nombre" autoComplete="off" spellCheck={false} value={nombre} maxLength={c ? 60 : 40} onChange={(e) => setNombre(e.target.value)} placeholder="Como le dicen en el restaurante…" className={cx(CAMPO, 'mt-2')} />
      </div>
      <div>
        <label htmlFor={`${id}-t`} className="text-[0.9375rem] font-medium">
          Teléfono
        </label>
        <input
          ref={campoTelefono}
          id={`${id}-t`}
          type="tel"
          name="telefono"
          inputMode="tel"
          autoComplete="off"
          spellCheck={false}
          value={telefono}
          maxLength={14}
          onChange={(e) => {
            setTelefono(e.target.value)
            setYaEs(null)
            setNo('')
          }}
          placeholder="10 dígitos…"
          aria-describedby={`${id}-ta`}
          className={cx(CAMPO, 'mt-2 tabular-nums')}
        />
        <p id={`${id}-ta`} className="a-etiqueta mt-1.5">
          {telefono && !telefonoBien ? 'Son 10 dígitos.' : conElMotor ? 'Sólo se usa para encontrarlo.' : 'Sólo se usa para mandarle su ticket por WhatsApp.'}
        </p>
      </div>
      {c && (
        <div>
          <label htmlFor={`${id}-c`} className="text-[0.9375rem] font-medium">
            Conviene saber
          </label>
          <textarea id={`${id}-c`} name="nota" rows={2} autoComplete="off" value={nota} maxLength={LO_MAS_DE_UNA_NOTA} onChange={(e) => setNota(e.target.value)} placeholder="Una alergia, dónde le gusta sentarse…" className={cx(CAMPO, 'mt-2 h-auto! resize-y py-2.5')} />
        </div>
      )}
      {yaEs && (
        <YaEsCliente c={yaEs}>
          {c ? (
            <Boton tono="secundario" cargando={va} onClick={() => unir(yaEs, c)} data-sonido="ninguno">
              Unir las dos fichas
            </Boton>
          ) : (
            <Boton tono="secundario" onClick={() => alTerminar(yaEs.id)}>
              Ver su ficha
            </Boton>
          )}
          <Boton tono="fantasma" cargando={va} onClick={() => guardar(true)} data-sonido="ninguno">
            Son dos personas
          </Boton>
        </YaEsCliente>
      )}
      {no && (
        <p role="alert">
          <Estado tono="alerta">{no}</Estado>
        </p>
      )}
      <div className="flex justify-end">
        <p className="sr-only" role="status">
          {falta ?? ''}
        </p>
        {!yaEs && (
          <Boton icono={c ? Tick02Icon : UserAdd01Icon} aria-disabled={falta !== null} cargando={va} onClick={() => guardar()} data-sonido="ninguno">
            {falta ?? (c ? 'Guardar' : 'Dar de alta')}
          </Boton>
        )}
      </div>
    </form>
  )
}
