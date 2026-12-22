// CRM con pulso · el estado del CRM: los tratos de la sesión y lo que les pasa (moverse de etapa,
// ganarse, perderse, recibir una propuesta, agendar la siguiente acción). Todo es local: la demo
// arranca igual cada vez y «Reiniciar» la regresa al principio.

import { useMemo, useRef, useState } from 'react'

import { conIva, mxn } from '../mx'
import { cifras, crearTratos, ETAPA, evento, indiceDe, llegada, YO, type Accion, type Etapa, type Trato } from './data'

export type Crm = ReturnType<typeof useCrm>

export function useCrm() {
  const [tratos, setTratos] = useState<Trato[]>(() => crearTratos(Date.now()))
  const llegadas = useRef(0)

  const cambiar = (id: string, f: (t: Trato) => Trato) => setTratos((ts) => ts.map((t) => (t.id === id ? f(t) : t)))

  /**
   * Lleva un trato a otra etapa. `contar: false` lo deja en Ganado sin contarlo todavía: el que se
   * soltó en la columna espera a que el giro de celebración lo confirme (`confirmarGanado`).
   */
  const mover = (id: string, etapa: Etapa, { contar = true }: { contar?: boolean } = {}) =>
    cambiar(id, (t) => {
      if (t.etapa === etapa && (etapa !== 'ganado' || t.ganado !== null || !contar)) return t
      const cuando = Date.now()
      const historial = t.etapa === etapa ? [...t.historial] : [...t.historial, evento(cuando, 'etapa', `Pasó de ${ETAPA[t.etapa].nombre} a ${ETAPA[etapa].nombre}.`, YO)]
      const gana = etapa === 'ganado' && contar
      if (gana) historial.push(evento(cuando, 'ganado', `Trato ganado por ${mxn(t.monto, true)} más IVA.`, YO))
      return { ...t, etapa, desde: t.etapa === etapa ? t.desde : cuando, nuevo: false, ganado: gana ? cuando : null, historial }
    })

  const confirmarGanado = (id: string) => mover(id, 'ganado')

  const perder = (id: string, motivo: string) =>
    cambiar(id, (t) => {
      const cuando = Date.now()
      return { ...t, perdido: { cuando, motivo }, nuevo: false, historial: [...t.historial, evento(cuando, 'perdido', `Trato perdido: ${motivo.toLowerCase()}.`, YO)] }
    })

  /** La propuesta salió: queda en el historial y el trato pasa a Propuesta si venía de antes. */
  const enviarPropuesta = (id: string) =>
    cambiar(id, (t) => {
      const cuando = Date.now()
      const historial = [...t.historial, evento(cuando, 'propuesta', `Propuesta enviada a ${t.contacto.correo}: ${t.kwp} kWp por ${mxn(conIva(t.monto).total, true)} con IVA.`, YO)]
      const avanza = indiceDe(t.etapa) < indiceDe('propuesta')
      if (avanza) historial.push(evento(cuando, 'etapa', `Pasó de ${ETAPA[t.etapa].nombre} a Propuesta.`, YO))
      return { ...t, propuesta: cuando, historial, nuevo: false, ...(avanza ? { etapa: 'propuesta' as const, desde: cuando } : null) }
    })

  const programar = (id: string, cuando: string) => cambiar(id, (t) => ({ ...t, siguiente: { accion: t.siguiente?.accion ?? 'llamada', cuando } }))
  const accion = (id: string, accion: Accion, cuando: string) => cambiar(id, (t) => ({ ...t, siguiente: { accion, cuando: t.siguiente?.cuando ?? cuando } }))
  const recordatorio = (id: string, encendido: boolean) => cambiar(id, (t) => ({ ...t, recordatorio: encendido }))
  const visto = (id: string) => cambiar(id, (t) => (t.nuevo ? { ...t, nuevo: false } : t))

  /** Llega un prospecto: entra al estado ya, pero el tablero lo muestra cuando `entrar` lo deja pasar. */
  const llegar = () => {
    const t = llegada(llegadas.current++, Date.now())
    setTratos((ts) => [{ ...t, llegando: true, nuevo: true }, ...ts.map((x) => (x.nuevo ? { ...x, nuevo: false } : x))])
    return t
  }
  const entrar = (id: string) => cambiar(id, (t) => (t.llegando ? { ...t, llegando: false } : t))

  const reiniciar = () => {
    llegadas.current = 0
    setTratos(crearTratos(Date.now()))
  }

  const numeros = useMemo(() => cifras(tratos, Date.now()), [tratos])
  const porId = useMemo(() => new Map(tratos.map((t) => [t.id, t])), [tratos])

  return { tratos, porId, cifras: numeros, mover, confirmarGanado, perder, enviarPropuesta, programar, accion, recordatorio, visto, llegar, entrar, reiniciar }
}
