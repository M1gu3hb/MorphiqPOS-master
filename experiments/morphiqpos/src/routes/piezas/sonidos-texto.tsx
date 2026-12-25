import { useRef, useState } from 'react'

import { momento } from '~/momentos'
import type { AvisosVivos } from '~/site/avisos-del-negocio'
import { escribirSonidos, leerSonidos } from '~/sonido/a-mano'
import { FAMILIAS } from '~/sonido/mapa'
import { Boton } from '~/ui/controles'
import { Hoja } from '~/ui/hoja'

import type { Sonidos } from './sonidos-estado'

// COPIAR Y PEGAR LOS SONIDOS: un texto corto que cabe en un mensaje. Lo pegado viene de fuera: sólo entra lo que existe.

const cuantos = (n: number) => (n === 0 ? '' : `, con ${n} a mano`)
export const dicho = ({ familia, aMano }: Pick<AvisosVivos['voz'], 'familia' | 'aMano'>) => `${FAMILIAS[familia].nombre}${cuantos(Object.keys(aMano).length)}`

/** Cuánto dura dicho «Copiado» (ms). */
const COPIADO = 1800
export function Copiar({ s }: { s: Sonidos }) {
  const [listo, setListo] = useState(false)
  const [aMano, setAMano] = useState(false)
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined)
  const texto = escribirSonidos(s)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      momento('opcion')
      setListo(true)
      clearTimeout(reloj.current)
      reloj.current = setTimeout(() => setListo(false), COPIADO)
    } catch {
      // Sin permiso para el portapapeles, se copia del cuadro.
      setAMano(true)
    }
  }
  return (
    <>
      <Boton tono="secundario" talla="chico" data-sonido="ninguno" className="sn-copiar" onClick={copiar}>
        <span aria-live="polite" key={listo ? 'si' : 'no'}>
          {listo ? 'Copiado' : 'Copiar mis sonidos'}
        </span>
      </Boton>
      <Hoja abierta={aMano} alCerrar={() => setAMano(false)} titulo="Mis sonidos" nota="Cópialo y pégalo en un mensaje.">
        <textarea className="sn-texto a-hundido" readOnly rows={6} value={texto} aria-label="Mis sonidos" spellCheck={false} onFocus={(ev) => ev.currentTarget.select()} />
      </Hoja>
    </>
  )
}

export function Pegar({ s }: { s: Sonidos }) {
  const [abierta, setAbierta] = useState(false)
  const [texto, setTexto] = useState('')
  const leido = leerSonidos(texto)
  const abrir = async () => {
    setTexto('')
    setAbierta(true)
    // Si el aparato deja leer lo copiado y son sonidos, ya sale puesto. Si no, se pega a mano.
    const copiado = await navigator.clipboard?.readText?.().catch(() => '')
    if (copiado && leerSonidos(copiado).ok) setTexto((ya) => ya || copiado)
  }
  const poner = () => {
    if (!leido.ok || !s.al.pegar(leido)) return
    momento('encender')
    setAbierta(false)
  }
  return (
    <>
      <Boton tono="secundario" talla="chico" onClick={abrir}>
        Pegar
      </Boton>
      <Hoja
        abierta={abierta}
        alCerrar={() => setAbierta(false)}
        titulo="Pegar sonidos"
        pie={
          <Boton tono="primario" disabled={!leido.ok} data-sonido="ninguno" onClick={poner}>
            Poner estos
          </Boton>
        }
      >
        <textarea className="sn-texto a-hundido" rows={6} value={texto} placeholder="MORPHIQ POS sonidos…" aria-label="Los sonidos copiados" aria-describedby="sn-leido" spellCheck={false} autoComplete="off" onChange={(ev) => setTexto(ev.target.value)} />
        <p id="sn-leido" role="status" className="sn-leido" data-mal={texto.trim() && !leido.ok ? '' : undefined}>
          {leido.ok ? (
            <>
              <b>{dicho(leido)}</b>
              {leido.sobran > 0 && ` ${leido.sobran === 1 ? 'Uno no se conoce y no entra.' : `${leido.sobran} no se conocen y no entran.`}`}
            </>
          ) : (
            texto.trim() && 'Ahí no vienen sonidos.'
          )}
        </p>
      </Hoja>
    </>
  )
}
