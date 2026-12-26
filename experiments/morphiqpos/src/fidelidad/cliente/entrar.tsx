import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { enDinero } from '~/data/restaurante'
import { momento } from '~/portal/momentos'
import type { PuertaTelefono } from '~/publico/pasos'
import { Comprobar } from '~/publico/comprobar'
import { Privacidad } from '~/publico/privacidad'

import type { Casa } from '../datos/puerta'
import { Premio } from '../premios'
import { tantos, unPremio } from '../textos'
import { Grande } from './grande'

// ENTRAR en dos toques: su nombre y su teléfono (los pone el teléfono solo), y el código, que llega y se comprueba solo. Mientras
// escribe su nombre, se va grabando en la tarjeta.

type Abierta = Extract<Casa, { abierta: true }>

/** Lo que se gana, en una frase. */
export function promesa({ programa: p }: Abierta): Readonly<{ grande: string; chico: string }> {
  const ultimo = p.premios.at(-1)
  if (p.como === 'visitas') {
    const antes = p.premios.length > 1 ? p.premios[0] : null
    return { grande: ultimo ? `Ven ${p.visitas.cuantas} veces y llévate ${unPremio(ultimo)}` : 'Tu tarjeta de cliente frecuente', chico: antes ? `Con ${antes.en} ${antes.en === 1 ? 'visita' : 'visitas'}, ${unPremio(antes)}.` : '' }
  }
  const [primero] = p.premios
  return { grande: primero ? `Con ${tantos(primero.en, 'puntos')} te llevas ${unPremio(primero)}` : 'Junta puntos en cada visita', chico: `Por cada ${enDinero(p.puntos.porCada / 100)} juntas ${tantos(p.puntos.da, 'puntos')}.` }
}

const LARGO = 40
function CampoNombre({ nombre, alEscribir, mal, enfoca, sigue }: { nombre: string; alEscribir: (n: string) => void; mal?: string | null; enfoca?: boolean; sigue: 'next' | 'done' }) {
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (enfoca) campo.current?.focus({ preventScroll: true })
  }, [enfoca])
  return (
    <div className="pu-grupo">
      <label className="pu-rotulo" htmlFor="tc-nombre">
        Tu nombre
      </label>
      <div className="pu-campo" data-mal={mal ? true : undefined}>
        <input
          ref={campo}
          id="tc-nombre"
          className="pu-entrada"
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint={sigue}
          maxLength={LARGO}
          value={nombre}
          aria-invalid={mal ? true : undefined}
          aria-describedby={mal ? 'tc-mal' : undefined}
          onChange={(e) => alEscribir(e.target.value)}
          onKeyDown={(e) => {
            if (sigue !== 'next' || e.key !== 'Enter') return
            e.preventDefault()
            campo.current?.form?.querySelector<HTMLInputElement>('input[type=tel]')?.focus()
          }}
        />
      </div>
    </div>
  )
}

export function Entrar({ casa, conTicket, telefono, nombre, alEscribir, alComprobar }: { casa: Abierta; conTicket: boolean; telefono: PuertaTelefono; nombre: string; alEscribir: (n: string) => void; alComprobar: (telefono: string) => void }): ReactNode {
  const { grande, chico } = promesa(casa)
  const { nombre: negocio, domicilio, contacto } = casa.negocio
  const abajo = conTicket ? `${chico} Lo que acabas de pagar ya cuenta.`.trim() : chico
  return (
    <section className="tc-paso">
      <div className="tc-promesa">
        <div>
          <Grande>{grande}</Grande>
          {abajo && <p className="tc-chico">{abajo}</p>}
        </div>
        {casa.programa.premios.length > 0 && (
          <span className="tc-antojo">
            <Premio nombre={(casa.programa.como === 'visitas' ? casa.programa.premios.at(-1)! : casa.programa.premios[0]).nombre} />
          </span>
        )}
      </div>
      <Comprobar puerta={telefono} boton="Quiero mi tarjeta" alComprobar={(t) => (momento('listo'), alComprobar(t))} arriba={<CampoNombre nombre={nombre} alEscribir={alEscribir} sigue="next" />}>
        <Privacidad negocio={negocio} domicilio={domicilio} contacto={contacto || 'en el negocio'} para="tarjeta" dias={casa.programa.guardaDias} />
      </Comprobar>
    </section>
  )
}

/** Sólo si no lo escribió antes de comprobar su teléfono. */
export function Nombre({ nombre, alEscribir, alListo }: { nombre: string; alEscribir: (n: string) => void; alListo: () => Promise<string | null> }) {
  const [ocupado, setOcupado] = useState(false)
  const [mal, setMal] = useState<string | null>(null)
  const listo = async (e: FormEvent) => {
    e.preventDefault()
    if (ocupado) return
    if (nombre.trim().length < 2) return setMal('Escribe tu nombre.')
    setOcupado(true)
    setMal(await alListo())
    setOcupado(false)
  }
  return (
    <form className="tc-paso pu" noValidate onSubmit={(e) => void listo(e)}>
      <Grande>¿A nombre de quién?</Grande>
      <CampoNombre nombre={nombre} alEscribir={(n) => (setMal(null), alEscribir(n))} mal={mal} enfoca sigue="done" />
      <p id="tc-mal" role="alert" className="pu-mal">
        {mal}
      </p>
      <button type="submit" className="pu-boton" aria-disabled={ocupado || undefined}>
        <span>Ya es mía</span>
      </button>
    </form>
  )
}
