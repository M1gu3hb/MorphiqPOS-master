import { useEffect, useRef, useState } from 'react'

import { conPieza, cuantasSon, deMasEnElCambio, enPalabras, loQueDieron, NINGUNA, repartir, valeEn, type Billetes, type Piezas } from '~/data/billetes'
import { enDinero } from '~/data/restaurante'
import { enEsteAparato } from '~/site/en-este-aparato'
import { seMueve } from '~/site/prefs'
import { Segmentado } from '~/ui/controles'
import { Cajon, EnChico, Gaveta } from '~/ui/gaveta'

// CON QUÉ PAGARON Y QUÉ SE DIO DE CAMBIO (Ventas y cobro → «Anotar billetes al cobrar», apagado de fábrica). Ya viene propuesto y
// se corrige tocando; con cambio que dar, sólo se anota si alguien tocó un montón: lo propuesto es una cuenta, no lo que se dio. Nunca
// detiene el cobro: lo que no cuadra se dice, y se cobra igual. Al regresar un pago es la misma gaveta al
// revés (ui/cobro/billetes-de-regreso.tsx).

const gaveta = enEsteAparato('morphiqpos-cobro-gaveta', (v) => v === true)
export const useGavetaDelCobro = gaveta.usa
type Lado = keyof Billetes

/** `recibido` y `cambio`, en pesos. `alRecibir`: lo que suman los billetes que se tocaron. `propone`: con cuáles se junta lo recibido. `empieza`: los que ya se saben. `escoge`: aun sin cambio, con cuáles lo decide quien los da. */
export function useBilletes({ recibido, cambio, alRecibir, propone = loQueDieron, empieza, escoge = false }: { recibido: number; cambio: number; alRecibir: (monto: number) => void; propone?: (monto: number) => Piezas; empieza?: Billetes; escoge?: boolean }) {
  const [dieron, setDieron] = useState<Piezas>(empieza?.entra ?? NINGUNA)
  // Lo corregido vale para ese cambio: si el monto cambia, se propone otra vez.
  const [dio, setDio] = useState<{ de: number; piezas: Piezas } | null>(empieza ? { de: cambio, piezas: empieza.sale } : null)
  const suyos = cuantasSon(dieron) > 0 && valeEn(dieron) === recibido
  const entra = suyos ? dieron : propone(recibido)
  const sale = dio?.de === cambio ? dio.piezas : repartir(cambio)
  const seAnotan = suyos || dio?.de === cambio || (!escoge && !cuantasSon(sale))
  const sumar = (lado: Lado, valor: number, n: number) => {
    if (lado === 'sale') return setDio({ de: cambio, piezas: conPieza(sale, valor, (sale[valor] ?? 0) + n) })
    // El primero que se toca empieza la cuenta de lo que dieron; quitar corrige lo propuesto.
    const van = conPieza(suyos || n < 0 ? entra : NINGUNA, valor, ((suyos || n < 0 ? entra : NINGUNA)[valor] ?? 0) + n)
    setDieron(van)
    alRecibir(valeEn(van))
  }
  return {
    entra,
    sale,
    deMas: deMasEnElCambio(sale, cambio),
    seAnotan,
    sumar,
    limpiar() {
      setDieron(NINGUNA)
      setDio(null)
    },
    /** Lo que se guarda con el cobro. Sin saber con qué pagaron o qué se dio, nada. */
    anota: (): Billetes | undefined => (seAnotan && cuantasSon(entra) ? { entra, sale } : undefined),
  }
}
export type LosBilletes = ReturnType<typeof useBilletes>

/** Cómo se dice cada lado: lo que se entrega y lo que vuelve de cambio. */
const AL_COBRAR = { entrega: 'Dieron', vuelve: 'Das', conCuales: 'Con qué billetes pagaron', cambio: 'Qué diste de cambio', mal: 'Diste' }
/** `sinNada`: el segundo montón cuando todavía no hay nada que dar. */
export type Dicho = typeof AL_COBRAR & { sinNada?: string }
const AL_TOCAR = 'Toca los que fueron'
/** El servidor sólo guarda los que suman: se dice en el frente, donde van las piezas. */
const NO_SE_ANOTAN = typeof __MOTOR__ !== 'undefined' && __MOTOR__ && 'Así no se anotan.'

/** Cuadros seguidos sin cambiar de tamaño para decir que ya terminó de abrirse. En cuadros y no en tiempo: en un aparato lento, uno solo tarda. */
const QUIETA = 10
/** En pantalla baja la tarjeta corre por dentro: el frente, con su aviso, se trae entero. Al llegar con la gaveta ya abierta no se mueve nada. */
function useFrenteALaVista(abierta: boolean, avisa: boolean) {
  const caja = useRef<HTMLDivElement>(null)
  const como = NO_SE_ANOTAN && abierta ? (avisa ? 'avisa' : 'abierta') : ''
  const antes = useRef(como)
  useEffect(() => {
    if (antes.current === como) return
    antes.current = como
    // Las teclas se pliegan mientras la gaveta crece: se mira a las dos, y se trae una sola vez.
    const lleva = caja.current?.parentElement
    if (!como || !lleva) return
    let [cuadro, alto, van] = [0, 0, 0]
    const mira = () => {
      const ahora = lleva.getBoundingClientRect().height
      van = ahora === alto ? van + 1 : 0
      alto = ahora
      if (van < QUIETA) cuadro = requestAnimationFrame(mira)
      else caja.current?.firstElementChild?.scrollIntoView({ block: 'nearest', behavior: seMueve() ? 'smooth' : 'auto' })
    }
    cuadro = requestAnimationFrame(mira)
    return () => cancelAnimationFrame(cuadro)
  }, [como])
  return caja
}

export function ConBilletes(p: { b: LosBilletes; recibido: number; cambio: number }) {
  return <DosMontones {...p} dicho={AL_COBRAR} abierta={gaveta.usa()} alAbrir={(v) => gaveta.guarda(() => v)} />
}

/** `falta`: lo que todavía no juntan los que se entregan. */
export function DosMontones({ b, recibido, cambio, falta = 0, dicho, abierta, alAbrir }: { b: LosBilletes; recibido: number; cambio: number; falta?: number; dicho: Dicho; abierta: boolean; alAbrir: (v: boolean) => void }) {
  const [lado, setLado] = useState<Lado>('entra')
  const [elegida, setElegida] = useState<number | null>(null)
  const cual: Lado = cambio > 0 ? lado : 'entra'
  const hay = cuantasSon(b.entra) > 0
  const mal = !hay ? '' : falta > 0 ? `Faltan ${enDinero(falta)}` : b.deMas !== 0 ? `${dicho.mal} ${enDinero(Math.abs(b.deMas))} de ${b.deMas > 0 ? 'más' : 'menos'}` : ''
  const caja = useFrenteALaVista(abierta, mal !== '')
  return (
    <div ref={caja} className="cb">
      <Gaveta
        abierta={abierta}
        alAbrir={alAbrir}
        aviso={mal}
        resumen={
          hay &&
          ((mal && NO_SE_ANOTAN) || (!b.seAnotan && AL_TOCAR) || (
            <>
              <span className="sr-only">{`${dicho.entrega} ${enPalabras(b.entra)}${cuantasSon(b.sale) ? `. De cambio, ${enPalabras(b.sale)}` : ''}`}</span>
              <EnChico piezas={b.entra} />
              {cuantasSon(b.sale) > 0 && (
                <>
                  <i aria-hidden>→</i>
                  <EnChico piezas={b.sale} />
                </>
              )}
            </>
          ))
        }
      >
        <Segmentado
          etiqueta="Qué se anota"
          talla="md"
          valor={cual}
          alCambiar={setLado}
          deshabilitado={cambio <= 0}
          opciones={[
            { value: 'entra', label: recibido > 0 ? `${dicho.entrega} ${enDinero(recibido)}` : dicho.entrega },
            { value: 'sale', label: cambio > 0 ? `${dicho.vuelve} ${enDinero(cambio)}` : (dicho.sinNada ?? 'Sin cambio') },
          ]}
        />
        <Cajon etiqueta={cual === 'entra' ? dicho.conCuales : dicho.cambio} piezas={b[cual]} elegida={elegida} alElegir={setElegida} alSumar={(valor, n) => b.sumar(cual, valor, n)} />
      </Gaveta>
      <p role="status" className="sr-only">
        {mal && `${mal}. ${NO_SE_ANOTAN || 'Se anota así.'}`}
      </p>
    </div>
  )
}
