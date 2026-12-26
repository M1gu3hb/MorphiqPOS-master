import { useEffect, useMemo, useRef, useState } from 'react'

import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'

import { entiende } from '../datos/codigo'
import type { DelNegocio } from '../datos/puerta'
import type { Hecho, LoQueVio, No, Programa, Quien, R } from '../datos/tipos'
import { canjeables, type PremioPublico } from '../datos/vista'
import { dice, tantos } from '../textos'
import { pideGerencia } from '../usa'

// ATENDER A UN CLIENTE: leer su código o buscarlo, sumarle su cuenta y entregarle su premio. Cada toque lleva su intento: si el mismo
// llega dos veces, cuenta una.

export type EnMano = Readonly<{ tarjeta: string; /** Sin ella se buscó por teléfono o por nombre: para canjear autoriza gerencia. */ lectura?: string; fijo?: boolean }>
export type PorCanjear = Readonly<{ id: string; premio: PremioPublico; vio: LoQueVio; intento: string }>
const intento = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

type Opciones = { puerta: DelNegocio; programa: Programa; /** Al cobrar: la cuenta de la que se está hablando. */ cuentaFija?: string }
export function useAtiende({ puerta, programa, cuentaFija }: Opciones) {
  const [enMano, setEnMano] = useState<EnMano | null>(null)
  const [texto, setTexto] = useState('')
  const [elegida, setElegida] = useState<string | null>(null)
  const [porCanjear, setPorCanjear] = useState<PorCanjear | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** El intento de sumar se queda hasta que salga bien: reintentar no suma dos veces. */
  const alSumar = useRef('')
  const { como } = programa

  const mia = enMano && puerta.ver(enMano.tarjeta)
  const cuentas = puerta.cuentas()
  const cuenta = cuentas.find((c) => c.folio === (cuentaFija ?? elegida)) ?? (cuentaFija ? null : (cuentas[0] ?? null))
  const previo = mia && cuenta ? puerta.previo({ tarjeta: mia.id, cuenta: cuenta.folio }) : null
  const encontradas = useMemo(() => (entiende(texto) ? [] : puerta.buscar(texto)), [texto, puerta])

  const mal = (r: No) => {
    momento('error')
    setError(dice(r, como))
  }
  const toma = (x: EnMano) => {
    setEnMano(x)
    setTexto('')
    setError(null)
    setPorCanjear(null)
    setElegida(null)
    alSumar.current = intento()
  }
  const suelta = () => {
    momento('cerrar')
    setEnMano(null)
    setPorCanjear(null)
    setError(null)
  }
  /** Lo que leyó la cámara o el lector de mano. Contesta el problema, si lo hubo. */
  const lee = async (leido: string): Promise<string | null> => {
    const r = await puerta.leer(leido)
    if (!r.ok) {
      mal(r)
      return dice(r, como)
    }
    momento('opcion')
    toma({ tarjeta: r.tarjeta, lectura: r.lectura, fijo: r.fijo })
    return null
  }
  // El lector de mano escribe como un teclado: en cuanto el código está completo, se lee.
  useEffect(() => {
    if (entiende(texto)) {
      setTexto('')
      void lee(texto)
    }
  }, [texto])

  /** Hace algo una sola vez, y si pide permiso, lo pide. */
  async function hace(asunto: { que: string; detalle?: string }, f: (autoriza: Quien | null) => Promise<R<Hecho>>): Promise<Hecho | null> {
    if (ocupado) return null
    setOcupado(true)
    setError(null)
    try {
      let r = await f(null)
      if (!r.ok && r.porque === 'pide-permiso') {
        const quien = await pideGerencia(asunto)
        if (!quien) return null
        r = await f(quien)
      }
      if (r.ok) return r
      mal(r)
      return null
    } finally {
      setOcupado(false)
    }
  }
  const deshacer = (movimiento: string, que: string) => () => {
    const i = intento()
    void hace({ que: `Deshacer: ${que}` }, (autoriza) => puerta.deshacer({ movimiento, intento: i }, autoriza)).then((r) => r && momento('deshacer'))
  }
  const listo = (r: Hecho, titulo: string, detalle?: string) => avisar({ titulo, detalle, accion: { texto: 'Deshacer', alHacer: deshacer(r.movimiento, titulo) } })

  return {
    enMano, mia, texto, setTexto, encontradas, cuentas, cuenta, previo, porCanjear, ocupado, error, lee, suelta,
    eligeCuenta: setElegida,
    elige: (tarjeta: string) => {
      momento('opcion')
      toma({ tarjeta })
    },
    canjeables: mia ? canjeables(mia.avance) : [],
    async sumar() {
      if (!mia || !cuenta) return
      const r = await hace({ que: 'Sumar' }, () => puerta.sumar({ tarjeta: mia.id, cuenta: cuenta.folio, lectura: enMano?.lectura, intento: alSumar.current }))
      if (!r) return
      alSumar.current = intento()
      const gano = r.gano.map((x) => x.nombre).join(' y ')
      listo(r, `${mia.nombre}: ${tantos(r.cuanto, como)} más`, gano ? `Ganó ${gano}` : cuenta.mesa)
    },
    async aMano(p: { cuanto: number; motivo: string; intento: string }) {
      if (!mia) return false
      const r = await hace({ que: `Sumar ${tantos(p.cuanto, como)} a mano`, detalle: mia.nombre }, (autoriza) => puerta.aMano({ ...p, tarjeta: mia.id }, autoriza))
      if (r) listo(r, `${mia.nombre}: ${tantos(r.cuanto, como)} a mano`)
      return !!r
    },
    pideCanje(x: { id: string; premio: PremioPublico } | null) {
      momento(x ? 'abrir' : 'cerrar')
      setError(null)
      setPorCanjear(x && mia ? { ...x, vio: { saldo: mia.avance.saldo, en: x.premio.en }, intento: intento() } : null)
    },
    async canjear() {
      if (!mia || !porCanjear) return
      const { id, premio, vio, intento: i } = porCanjear
      const r = await hace({ que: `Entregar ${premio.nombre}`, detalle: mia.nombre }, (autoriza) => puerta.canjear({ tarjeta: mia.id, premio: id, lectura: enMano?.lectura, vio, intento: i }, autoriza))
      // Si algo cambió, se vuelve a escoger con lo de ahora.
      setPorCanjear(null)
      if (!r) return
      momento('descuento')
      listo(r, `${premio.nombre} para ${mia.nombre}`, 'Entregado')
    },
  }
}
export type Atiende = ReturnType<typeof useAtiende>
