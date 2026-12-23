import { Calendar03Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { AHORA } from '~/data/restaurante'
import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { laMesa } from '~/site/nombres'
import { liberarMesa, nombreDeMesa, reservarMesa, sesion, useSesion } from '~/site/sesion'

import { avisar } from '../aviso'
import { Boton } from '../controles'
import { CAMPO, Contador } from '../entradas'
import { Hoja } from '../hoja'
import { SelectorMesa } from '../mesa'
import { Motivos } from '../motivos'

/** Las horas que se ofrecen: cada media hora desde la siguiente, hasta el cierre de cocina. */
const HORAS: readonly string[] = (() => {
  const desde = Math.ceil((AHORA.hora * 60 + AHORA.minuto + 1) / 30) * 30
  return Array.from({ length: 5 }, (_, i) => desde + i * 30).map((t) => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`)
})()

const personas = (n: number) => `${n} ${n === 1 ? 'persona' : 'personas'}`

/**
 * Guardar una mesa para alguien: a nombre de quién, a qué hora, cuántos vienen y en cuál. La mesa sale ya puesta si
 * se abrió desde una libre; las que no alcanzan para el grupo se apagan. Al guardar, la mesa se puntea en el plano.
 */
export function HojaReserva({ abierta, alCerrar, mesa: sugerida, alGuardar }: { abierta: boolean; alCerrar: () => void; mesa: number | null; alGuardar?: (n: number) => void }) {
  const s = useSesion()
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [hora, setHora] = useState<string | null>(null)
  const [vienen, setVienen] = useState(2)
  const [mesa, setMesa] = useState<number | null>(sugerida)
  // Cada vez que se abre empieza limpia, con la mesa desde la que se pidió.
  useEffect(() => {
    if (!abierta) return
    setNombre('')
    setHora(null)
    setVienen(2)
    setMesa(sugerida)
  }, [abierta, sugerida])

  const cabe = (m: Mesa) => m.estado === 'libre' && m.sillas >= vienen
  const elegida = s.mesas.find((m) => m.n === mesa && cabe(m)) ?? null
  const falta = nombre.trim().length < 2 ? 'Escribe a nombre de quién' : !hora ? 'Elige la hora' : !elegida ? 'Elige una mesa donde quepan' : null

  // Con algo faltante el botón no guarda: lleva al primer campo que falta.
  const campoNombre = useRef<HTMLInputElement>(null)
  const campoHora = useRef<HTMLDivElement>(null)
  const campoMesa = useRef<HTMLDivElement>(null)
  const irALoQueFalta = () => {
    if (nombre.trim().length < 2) return campoNombre.current?.focus()
    const caja = !hora ? campoHora.current : campoMesa.current
    caja?.querySelector<HTMLElement>('[aria-checked="true"], [aria-pressed="true"], [tabindex="0"], button:not(:disabled)')?.focus()
  }

  const guardar = () => {
    if (falta) return irALoQueFalta()
    if (!elegida || !hora) return
    const n = elegida.n
    const quien = nombre.trim()
    if (!reservarMesa(n, { hora, nombre: quien, personas: vienen })) return
    momento('reserva')
    alCerrar()
    alGuardar?.(n)
    avisar({
      titulo: `${nombreDeMesa(n)} reservada a las ${hora}`,
      detalle: `${quien}, ${personas(vienen)}`,
      icono: Calendar03Icon,
      accion: {
        texto: 'Deshacer',
        alHacer: () => {
          if (sesion().mesas.find((m) => m.n === n)?.estado === 'reservada') liberarMesa(n)
        },
      },
    })
  }

  return (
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
          <Boton icono={Calendar03Icon} aria-disabled={!!falta} onClick={guardar} data-sonido="ninguno">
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
          <Motivos titulo="Hora" nota={`Son las ${AHORA.texto}`} opciones={HORAS} valor={hora} alElegir={setHora} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <p className="text-[0.9375rem] font-medium">Cuántos vienen</p>
          <Contador etiqueta="Personas de la reserva" valor={vienen} min={1} max={12} alCambiar={setVienen} />
        </div>
        <div ref={campoMesa}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[0.9375rem] font-medium">Mesa</p>
            <p className="a-etiqueta">{elegida ? `${nombreDeMesa(elegida.n)}, para ${elegida.sillas}` : `Libres donde caben ${vienen}`}</p>
          </div>
          <SelectorMesa className="mt-3" mesas={s.mesas} valor={elegida?.n ?? null} puede={cabe} alElegir={setMesa} />
        </div>
      </form>
    </Hoja>
  )
}
