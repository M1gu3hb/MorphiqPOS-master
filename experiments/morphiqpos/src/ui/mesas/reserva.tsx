import { Calendar03Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { aDeshoras, enHora, horaAbierta, horaDentro, horaSensata, ventanaDe } from '~/data/horas'
import { AHORA } from '~/data/restaurante'
import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { NoSePudo } from '~/site/datos/gesto'
import { abreHoy } from '~/site/datos/mesas-vivas'
import { estorbosEnLinea, useLibroEnLinea } from '~/site/libro-en-linea'
import { negocio, useNegocio } from '~/site/negocio-vivo'
import { laMesa } from '~/site/nombres'
import { despues, liberarMesa, nombreDeMesa, reservarMesa, sesion, useGesto, useSesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { Boton } from '../controles'
import { CAMPO, Contador } from '../entradas'
import { Hoja } from '../hoja'
import { SelectorMesa } from '../mesa'
import { RelojRuleta } from '../reloj-ruleta'

export const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`

/** Con el motor se puede apartar a cualquier hora del día: fuera del horario se pregunta antes. */
const elHorario = ({ horario }: { horario: string }) => (MOTOR ? '' : horario)
const abre = () => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? abreHoy() : null)
function propuesta() {
  const h = horaSensata(ventanaDe(elHorario(negocio()), AHORA))
  return h === null ? null : horaAbierta(abre(), h)
}

/**
 * Guardar una mesa para alguien: a nombre de quién, a qué hora, cuántos vienen y en cuál. La mesa sale ya puesta si
 * se abrió desde una libre; las que no alcanzan para el grupo se apagan. Al guardar, la mesa se puntea en el plano.
 */
export function HojaReserva({ abierta, alCerrar, mesa: sugerida, alGuardar }: { abierta: boolean; alCerrar: () => void; mesa: number | null; alGuardar?: (n: number) => void }) {
  const s = useSesion()
  const id = useId()
  const [nombre, setNombre] = useState('')
  // Hoy, de lo que falta del turno: ni lo que ya pasó ni fuera del horario. Sin nada libre (ya cerró) no hay qué elegir.
  const ventana = ventanaDe(elHorario(useNegocio()), AHORA)
  const [hora, setHora] = useState<number | null>(propuesta)
  const [vienen, setVienen] = useState(2)
  const [mesa, setMesa] = useState<number | null>(sugerida)
  const [vez, setVez] = useState(0)
  /** Por qué se pregunta antes de apartarla: a esa hora está cerrado. */
  const [cerrado, setCerrado] = useState('')
  // Cada vez que se abre empieza limpia, con la mesa desde la que se pidió.
  useEffect(() => {
    if (!abierta) return
    setNombre('')
    setHora(propuesta())
    setCerrado('')
    setVez((v) => v + 1)
    setVienen(2)
    setMesa(sugerida)
  }, [abierta, sugerida])

  // La que ya reservaron en línea a esa hora no se aparta dos veces, aunque entre mientras esta hoja está abierta.
  useLibroEnLinea(false)
  const estorba = hora === null ? null : estorbosEnLinea(hora, vienen)
  const cabe = (m: Mesa) => m.estado === 'libre' && m.sillas >= vienen && !estorba?.(m.n)
  const yaEs = mesa === null ? null : estorba?.(mesa)
  const elegida = s.mesas.find((m) => m.n === mesa && cabe(m)) ?? null
  const falta = nombre.trim().length < 2 ? 'Escribe a nombre de quién' : hora === null ? 'Hoy ya no hay horas' : !elegida ? (yaEs ? 'Elige otra mesa' : 'Elige una mesa donde quepan') : null

  // Con algo faltante el botón no guarda: lleva al primer campo que falta.
  const campoNombre = useRef<HTMLInputElement>(null)
  const campoHora = useRef<HTMLDivElement>(null)
  const campoMesa = useRef<HTMLDivElement>(null)
  const irALoQueFalta = () => {
    if (nombre.trim().length < 2) return campoNombre.current?.focus()
    const caja = hora === null ? campoHora.current : campoMesa.current
    caja?.querySelector<HTMLElement>('[aria-checked="true"], [aria-pressed="true"], [tabindex="0"], button:not(:disabled)')?.focus()
  }

  const manda = useGesto('reservarMesa', String(mesa ?? ''))?.fase === 'enviando'
  const preguntar = (porque: string) => {
    momento('atencion')
    setCerrado(porque)
  }
  const guardar = (aunqueCierre = false) => {
    if (falta) return irALoQueFalta()
    if (!elegida || hora === null) return
    if (!aunqueCierre && !horaDentro(abre(), hora)) return preguntar(aDeshoras(abre(), hora))
    const n = elegida.n
    const quien = nombre.trim()
    const va: unknown = reservarMesa(n, { hora: enHora(hora), nombre: quien, personas: vienen }, aunqueCierre)
    // El horario pudo cambiar mientras tanto: lo dice el servidor, y se pregunta igual.
    const hecho = va instanceof Promise ? va.catch((e: unknown) => (e instanceof NoSePudo && e.fueraDeHorario ? (preguntar(e.detalle), false) : Promise.reject(e))) : va
    despues(hecho, () => {
      momento('reserva')
      setCerrado('')
      alCerrar()
      alGuardar?.(n)
      avisar({
        titulo: `${nombreDeMesa(n)} reservada a las ${enHora(hora)}`,
        detalle: `${quien}, ${personas(vienen)}`,
        icono: Calendar03Icon,
        accion: {
          texto: 'Deshacer',
          alHacer: () => {
            if (sesion().mesas.find((m) => m.n === n)?.estado === 'reservada') liberarMesa(n)
          },
        },
      })
    })
  }

  return (
    <>
      <Hoja
        abierta={abierta}
        alCerrar={alCerrar}
        titulo="Nueva reserva"
        nota="La mesa se guarda hasta su hora: en el plano queda punteada."
        pie={
          <>
            <Boton tono="fantasma" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton icono={Calendar03Icon} aria-disabled={!!falta} cargando={manda} onClick={() => guardar()} data-sonido="ninguno">
              {falta ?? `Reservar ${laMesa(elegida!.n)}`}
            </Boton>
            <p className="sr-only" role="status">
              {falta ? `Falta: ${falta.charAt(0).toLowerCase()}${falta.slice(1)}.` : ''}
            </p>
          </>
        }
      >
        <form
          className="grid gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            guardar()
          }}
        >
          <div>
            <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
              A nombre de
            </label>
            <input ref={campoNombre} id={`${id}-n`} type="text" name="reserva" autoComplete="off" spellCheck={false} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} placeholder="Familia Robles…" className={`${CAMPO} mt-2`} />
          </div>
          <div ref={campoHora}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[0.9375rem] font-medium">Hora</p>
              <p className="a-etiqueta">Son las {AHORA.texto}</p>
            </div>
            <RelojRuleta key={vez} className="mx-auto mt-3" etiqueta="Hora de la reserva" valor={hora ?? AHORA.hora * 60} alCambiar={setHora} ventana={ventana} deshabilitado={hora === null} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <p className="text-[0.9375rem] font-medium">Cuántos vienen</p>
            <Contador etiqueta="Personas de la reserva" valor={vienen} min={1} max={12} alCambiar={setVienen} />
          </div>
          <div ref={campoMesa}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[0.9375rem] font-medium">Mesa</p>
              <p className="a-etiqueta">{elegida ? `${nombreDeMesa(elegida.n)}, para ${elegida.sillas}` : yaEs ? `${nombreDeMesa(mesa!)} ya es de las ${yaEs}` : `Libres donde caben ${vienen}`}</p>
            </div>
            <SelectorMesa className="mt-3" mesas={s.mesas} valor={elegida?.n ?? null} puede={cabe} alElegir={setMesa} />
          </div>
        </form>
      </Hoja>
      {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && <FueraDeHorario porque={cerrado} reserva={manda} alCerrar={() => setCerrado('')} alReservar={() => guardar(true)} />}
    </>
  )
}

/** A esa hora está cerrado. Se puede apartar, pero hay que quererlo: alguien se queda a esperarlos. */
function FueraDeHorario({ porque, reserva, alCerrar, alReservar }: { porque: string; reserva: boolean; alCerrar: () => void; alReservar: () => void }) {
  // Mientras se cierra, sigue diciendo lo que decía.
  const ultimo = useRef(porque)
  if (porque) ultimo.current = porque
  return (
    <Hoja
      abierta={porque !== ''}
      alCerrar={alCerrar}
      titulo="¿Reservar fuera del horario?"
      pie={
        <>
          <Boton tono="fantasma" onClick={alCerrar}>
            Cambiar la hora
          </Boton>
          <Boton icono={Calendar03Icon} cargando={reserva} onClick={alReservar} data-sonido="ninguno">
            Reservar así
          </Boton>
        </>
      }
    >
      <p className="text-[0.9375rem] text-pretty tabular-nums">{ultimo.current}</p>
    </Hoja>
  )
}
