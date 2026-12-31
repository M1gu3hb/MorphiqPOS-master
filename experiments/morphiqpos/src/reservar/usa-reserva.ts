import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import type { ConQue, Dia, HoraLibre, Lugar, Lugares, Mia, Min, No, Parecida, Puerta } from './datos/tipos'
import { pasosDe, queFalta, VACIO, yaNoSeDa, type Borrador, type Vista } from './pasos'

// EL HILO DE LA PÁGINA: en qué paso va, lo que ya escogió y lo que contesta la puerta. Las piezas sólo dibujan.

const clave = () => crypto.randomUUID()
/** Con el servidor cada pregunta viaja y cuesta: sólo se pregunta lo que se está viendo. */
const VIAJA = typeof __MOTOR__ !== 'undefined' && __MOTOR__

/** Pide algo y lo vuelve a pedir si cambian los datos. Mientras llega lo nuevo se queda lo de antes: nada parpadea. */
function useTrae<T>(puerta: Puerta, pide: (() => Promise<T>) | null, de: string): T | null {
  const [hay, pon] = useState<{ de: string; es: T } | null>(null)
  const [vez, otra] = useState(0)
  useEffect(() => puerta.alCambiar(() => otra((n) => n + 1)), [puerta])
  useEffect(() => {
    if (!pide) return
    let vale = true
    void pide().then((es) => vale && pon({ de, es }))
    return () => void (vale = false)
  }, [puerta, de, vez, !!pide])
  return hay?.de === de ? hay.es : null
}

export type Inicio = Readonly<{ vista?: Vista; borrador?: Partial<Borrador>; llave?: string }>
type Estado = Readonly<{ vista: Vista; sentido: 1 | -1; b: Borrador; mia: Mia | null; mueve: Mia | null; no: No | null; ocupado: boolean }>

export function useReserva(puerta: Puerta, { inicio, conRuta }: { inicio?: Inicio; /** La página: el botón de regresar del teléfono va un paso atrás. */ conRuta: boolean }) {
  const casa = useSyncExternalStore(puerta.alCambiar, puerta.casa)
  const [s, pon] = useState<Estado>(() => ({ vista: inicio?.vista ?? 'personas', sentido: 1, b: { ...VACIO, nombre: puerta.conocido()?.nombre ?? '', ...inicio?.borrador }, mia: null, mueve: null, no: null, ocupado: false }))
  const vivo = useRef(s)
  vivo.current = s
  const cambia = useCallback((c: Partial<Estado> | ((e: Estado) => Partial<Estado>)) => pon((e) => ({ ...e, ...(typeof c === 'function' ? c(e) : c) })), [])
  const orden = ['mia', ...pasosDe(casa.elige)]
  const va = useCallback(
    (vista: Vista, mas: Partial<Estado> = {}) => {
      const antes = vivo.current.vista
      const sentido = vista === 'mia' || orden.indexOf(vista) > orden.indexOf(antes) ? 1 : -1
      if (conRuta && vista !== antes) history[vista === 'mia' ? 'replaceState' : 'pushState']({ r: vista }, '', vista === 'mia' && mas.mia ? `#${mas.mia.llave}` : location.pathname + location.search)
      cambia({ vista, sentido, no: null, ...mas })
    },
    [conRuta, casa.elige],
  )

  // Una reserva que ya existe: por su enlace, o la que se acaba de hacer. Se vuelve a leer cuando algo cambia.
  const lee = useCallback(async (llave: string) => {
    const mia = await puerta.mia(llave)
    if (mia) cambia((e) => (e.vista === 'mia' || !e.mia ? { mia, vista: 'mia' } : {}))
    return mia
  }, [puerta])
  const [busca, ponBusca] = useState(!!inicio?.llave)
  useEffect(() => {
    const llave = inicio?.llave
    if (llave) void lee(llave).then((m) => (ponBusca(false), m || cambia({ no: { ok: false, porque: 'no-encontrada' } })))
  }, [])
  useEffect(() => {
    const otra = () => vivo.current.mia && void puerta.mia(vivo.current.mia.llave).then((mia) => mia && cambia({ mia }))
    const t = setInterval(otra, 5000)
    const fin = puerta.alCambiar(otra)
    return () => (clearInterval(t), fin())
  }, [puerta])
  useEffect(() => {
    if (!conRuta) return
    history.replaceState({ r: vivo.current.vista }, '')
    const f = (e: PopStateEvent) => {
      const r = (e.state as { r?: Vista } | null)?.r
      if (r && r !== 'mia') cambia((x) => ({ vista: r, sentido: -1, no: null, mia: null }))
    }
    addEventListener('popstate', f)
    return () => removeEventListener('popstate', f)
  }, [conRuta])

  const { b, mueve } = s
  const enLaSuya = s.vista === 'mia' || busca
  const escoge = !VIAJA || (!enLaSuya && casa.estado === 'abierta')
  const con = mueve ? { mueve: mueve.llave } : {}
  const dias = useTrae(puerta, escoge ? () => puerta.dias({ personas: b.personas, ...con }) : null, `${b.personas}|${mueve?.llave}`)
  const horas = useTrae<readonly HoraLibre[]>(puerta, escoge && b.dia ? () => puerta.horas({ personas: b.personas, dia: b.dia!, ...con }) : null, `${b.personas}|${b.dia}|${mueve?.llave}`)
  const lugares = useTrae<Lugares>(puerta, escoge && !(VIAJA && casa.elige === 'asignan') && b.dia && b.min !== null ? () => puerta.lugares({ personas: b.personas, dia: b.dia!, min: b.min!, ...con }) : null, `${b.personas}|${b.dia}|${b.min}|${mueve?.llave}`)
  const [mias, ponMias] = useState<readonly Mia[]>([])
  const leeMias = !VIAJA || (!enLaSuya && (casa.estado === 'abierta' || casa.estado === 'cerrada'))
  useEffect(() => {
    if (!leeMias) return
    const f = () => void puerta.mias().then(ponMias)
    f()
    return puerta.alCambiar(f)
  }, [puerta, leeMias])
  useEffect(() => puerta.enLaSuya?.(s.vista === 'mia'), [puerta, s.vista])
  // En pausa no se aparta, pero quien ya tiene su reserva la ve. Si estaba apartando otra o cambiando la suya, se le dice que eso no.
  useEffect(() => {
    if (!VIAJA || casa.estado !== 'cerrada' || enLaSuya) return
    let vale = true
    const { mueve } = vivo.current
    void (mueve ? Promise.resolve([mueve]) : puerta.mias()).then(([suya]) => vale && suya && va('mia', { mia: suya, mueve: null, no: vivo.current.b.dia ? { ok: false, porque: 'cerrada' } : null }))
    return () => void (vale = false)
  }, [puerta, casa.estado, enLaSuya])

  // Al regresar y cambiar cuántos son, su hora puede ya no darse: se vuelve a preguntar. Si otro se la gana mientras escribe no se le
  // quita de las manos: eso lo contesta la puerta al apartar, con algo parecido.
  const tanda = `${b.personas}|${b.dia}`
  const revisada = useRef(tanda)
  useEffect(() => {
    if (!horas || s.vista === 'mia' || revisada.current === tanda) return
    revisada.current = tanda
    if (yaNoSeDa(b.min, horas)) cambia((e) => ({ b: { ...e.b, min: null, lugar: null, cualquiera: false }, vista: e.vista === 'personas' || e.vista === 'dia' ? e.vista : 'hora', sentido: -1 }))
  }, [horas, tanda, s.vista])

  const pide = horas?.find((h) => h.min === b.min)?.pide ?? null
  const elige = (c: Partial<Borrador>) => cambia((e) => ({ b: { ...e.b, ...c }, no: null }))
  /** Elige y sigue al primero que falta. */
  const sigue = (c: Partial<Borrador> = {}) => {
    const b = { ...vivo.current.b, ...c }
    va(queFalta(casa.elige, b), { b })
  }

  // Repetir lo mismo lleva la misma clave: si se cayó la red a la mitad, no se aparta dos veces.
  const intento = useRef({ de: '', clave: '' })
  const claveDe = (de: string) => {
    if (intento.current.de !== de) intento.current = { de, clave: clave() }
    return intento.current.clave
  }
  const ocupa = async <T,>(hacer: () => Promise<T>): Promise<T | null> => {
    if (vivo.current.ocupado) return null
    cambia({ ocupado: true, no: null })
    try {
      return await hacer()
    } finally {
      cambia({ ocupado: false })
    }
  }
  const aparta = (c: Partial<Borrador> = {}) =>
    ocupa(async () => {
      const b = { ...vivo.current.b, ...c }
      if (!b.dia || b.min === null) return null
      const { personas, dia, min, lugar, nombre, respuestas } = b
      const cual = vivo.current.mueve?.llave
      const pedido = { personas, dia, min, lugar, nombre: nombre.trim(), respuestas, intento: claveDe(JSON.stringify([cual, b])) }
      const r = cual ? await puerta.cambiar({ ...pedido, llave: cual }) : await puerta.apartar(pedido)
      if (!r.ok && r.porque !== 'sin-red' && r.porque !== 'fallo') intento.current.de = ''
      if (r.ok) va('mia', { mia: r.mia, mueve: null, b })
      else cambia({ no: r, b })
      return r
    })
  const conLaMia = (hacer: (llave: string) => Promise<{ ok: true; mia: Mia } | No>) =>
    ocupa(async () => {
      const llave = vivo.current.mia?.llave
      if (!llave) return null
      const r = await hacer(llave)
      cambia(r.ok ? { mia: r.mia } : { no: r })
      return r
    })
  return {
    ...s, casa, dias, horas, lugares, pide, mias, va, elige, sigue, aparta,
    ve: (m: Mia) => va('mia', { mia: m, mueve: null }),
    tomaParecida: (p: Parecida) => {
      const c = { dia: p.dia, min: p.min, lugar: p.lugar as Lugar }
      cambia((e) => ({ b: { ...e.b, ...c } }))
      return aparta(c)
    },
    /** Cambiarla: los mismos pasos, con lo que ya tenía puesto. */
    empiezaCambio: () => {
      const m = vivo.current.mia
      if (!m) return
      va('dia', { mueve: m, mia: null, b: { ...vivo.current.b, personas: m.personas, dia: m.dia as Dia, min: m.min as Min, lugar: m.lugar?.mesaId ? { mesa: m.lugar.mesaId } : null, cualquiera: casa.elige === 'mapa' && !m.lugar?.mesaId, nombre: m.nombre } })
    },
    cancela: () => conLaMia((llave) => puerta.cancelar({ llave, intento: claveDe(`cancela ${llave}`) })),
    paga: (con: ConQue) =>
      ocupa(async () => {
        const llave = vivo.current.mia?.llave
        if (!llave) return null
        const r = await puerta.pagar({ llave, con, intento: claveDe(`paga ${llave} ${con}`) })
        if (!r.ok) cambia({ no: r })
        return r
      }),
    otra: () => va('personas', { mia: null, mueve: null, b: { ...VACIO, nombre: vivo.current.b.nombre } }),
  }
}
export type Hilo = ReturnType<typeof useReserva>
