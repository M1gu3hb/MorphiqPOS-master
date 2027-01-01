import { useEffect, useMemo, useRef, useState } from 'react'

import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'

import { entiende } from '../datos/codigo'
import type { DeAtender, EnCuenta } from '../datos/puerta'
import type { Encontrada } from '../datos/tarjetas'
import type { Hecho, LoQueVio, No, Programa, Quien, R } from '../datos/tipos'
import { canjeables, type PorRegresar, type PremioPublico } from '../datos/vista'
import { dice, elPremio, tantos } from '../textos'
import { conPermiso } from '../usa'

// ATENDER A UN CLIENTE: leer su código o buscarlo, sumarle su cuenta y entregarle su premio. Cada toque lleva su intento: si el mismo
// llega dos veces, cuenta una.

export type EnMano = Readonly<{ tarjeta: string; /** Sin ella se buscó por teléfono o por nombre: para canjear autoriza gerencia. */ lectura?: string; fijo?: boolean }>
export type PorCanjear = Readonly<{ id: string; premio: PremioPublico; vio: LoQueVio; intento: string }>
const intento = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

type Opciones = {
  puerta: DeAtender
  programa: Programa
  /** Al cobrar: la cuenta de la que se está hablando. */
  cuentaFija?: string
  /** Antes de cobrar: el platillo de la cuenta que se lleva con su premio. */
  enCuenta?: EnCuenta
}
export function useAtiende({ puerta, programa, cuentaFija, enCuenta }: Opciones) {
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
  // Mientras el lector de mano va escribiendo un código, no se busca a nadie.
  const seBusca = /^mf1/i.test(texto.trim()) ? '' : texto
  useEffect(() => puerta.busca?.(seBusca), [seBusca])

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
    puerta.suelta?.()
    setEnMano(null)
    setPorCanjear(null)
    setError(null)
  }
  /** Con el servidor hay que traerla: se toma cuando ya se puede ver. Contesta el problema, si lo hubo. */
  async function trae(una: ReturnType<NonNullable<DeAtender['trae']>>, con?: Omit<EnMano, 'tarjeta'>): Promise<string | null> {
    if (ocupado) return null
    setOcupado(true)
    setError(null)
    const r = await una
    setOcupado(false)
    if (r.ok) toma({ tarjeta: r.tarjeta, ...con })
    else mal(r)
    return r.ok ? null : dice(r, como)
  }
  /** Lo que leyó la cámara o el lector de mano. Contesta el problema, si lo hubo. */
  const lee = async (leido: string): Promise<string | null> => {
    const r = await puerta.leer(leido)
    if (!r.ok) {
      mal(r)
      return dice(r, como)
    }
    momento('opcion')
    const con = { lectura: r.lectura, fijo: r.fijo }
    if (puerta.trae) return trae(puerta.trae({ id: r.tarjeta }), con)
    toma({ tarjeta: r.tarjeta, ...con })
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
      const r = await conPermiso(asunto, como, f)
      if (!r) return null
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
    /** Todavía no contesta el servidor, o no contestó. */
    buscando: puerta.buscando === true,
    noBusco: puerta.noBusco ? dice(puerta.noBusco, como) : null,
    elige: (x: Pick<Encontrada, 'id' | 'sinTarjeta'>) => {
      momento('opcion')
      if (puerta.trae) void trae(puerta.trae(x))
      else toma({ tarjeta: x.id })
    },
    /** Uno que viene por primera vez. Sin esto, se hace la suya él mismo con su teléfono. */
    alta:
      puerta.alta &&
      (async (datos: { nombre: string; telefono: string }): Promise<DeAlta> => {
        const una = puerta.alta!(datos)
        const no = await trae(una)
        const r = await una
        // Ya está: se busca con ese teléfono, y sale de quién es.
        const yaEsta = !r.ok && r.porque === 'ya-esta'
        if (yaEsta) setTexto(datos.telefono)
        return { no, yaEsta }
      }),
    enlace: puerta.enlace,
    /** Nulo: se arrepintió. */
    cambiaEnlace: puerta.cambiaEnlace && ((tarjeta: string, nombre: string) => conPermiso({ que: 'Cambiar su enlace', detalle: nombre }, como, () => puerta.cambiaEnlace!(tarjeta))),
    /** La de quien ya se sabe quién es, sin que nadie la busque. */
    abre: (x: Pick<Encontrada, 'id' | 'sinTarjeta'>) => (puerta.trae ? trae(puerta.trae(x)) : Promise.resolve(null)),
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
    porRegresar: mia?.porRegresar ?? [],
    /** Ya devolvieron la cuenta en la que lo usó. Una vez: después sale entre lo que puede llevarse. */
    async regresaPremio({ movimiento, nombre }: PorRegresar) {
      const i = intento()
      const r = await hace({ que: `Regresarle ${elPremio({ nombre })}`, detalle: mia?.nombre }, (autoriza) => puerta.deshacer({ movimiento, intento: i }, autoriza))
      if (!r) return
      momento('deshacer')
      avisar({ titulo: `${nombre} volvió a su tarjeta`, detalle: mia?.nombre })
    },
    pideCanje(x: { id: string; premio: PremioPublico } | null) {
      momento(x ? 'abrir' : 'cerrar')
      setError(null)
      setPorCanjear(x && mia ? { ...x, vio: { saldo: mia.avance.saldo, en: x.premio.en }, intento: intento() } : null)
    },
    async canjear() {
      if (!mia || !porCanjear) return
      const { id, premio, vio, intento: i } = porCanjear
      const p = { tarjeta: mia.id, premio: id, lectura: enMano?.lectura, vio, intento: i }
      // En una cuenta se dice también en qué platillo: gerencia ve qué es lo que ya no se va a cobrar.
      const asunto = enCuenta ? { que: `Usar ${premio.nombre}`, detalle: `${enCuenta.platillo} · ${mia.nombre}` } : { que: `Entregar ${premio.nombre}`, detalle: mia.nombre }
      const r = await hace(asunto, (autoriza) => (enCuenta && puerta.enCuenta ? puerta.enCuenta({ ...p, ...enCuenta }) : puerta.canjear(p, autoriza)))
      // Si algo cambió, se vuelve a escoger con lo de ahora.
      setPorCanjear(null)
      if (!r) return
      momento('descuento')
      // En una cuenta se quita ahí mismo, con su cortesía: así el platillo vuelve a cobrarse.
      if (enCuenta) avisar({ titulo: `${premio.nombre} para ${mia.nombre}`, detalle: `${enCuenta.platillo} ya no se cobra` })
      else listo(r, `${premio.nombre} para ${mia.nombre}`, 'Entregado')
      return true
    },
  }
}
/** `no`: por qué no se hizo. */
type DeAlta = Readonly<{ no: string | null; yaEsta: boolean }>
export type Atiende = ReturnType<typeof useAtiende>
