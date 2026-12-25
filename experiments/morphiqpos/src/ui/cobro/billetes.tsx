import { useState } from 'react'

import { conPieza, cuantasSon, deMasEnElCambio, enPalabras, loQueDieron, NINGUNA, repartir, valeEn, type Billetes, type Piezas } from '~/data/billetes'
import { enDinero } from '~/data/restaurante'
import { enEsteAparato } from '~/site/en-este-aparato'
import { Segmentado } from '~/ui/controles'
import { Cajon, EnChico, Gaveta } from '~/ui/gaveta'

// CON QUÉ PAGARON Y QUÉ SE DIO DE CAMBIO (Ventas y cobro → «Anotar billetes al cobrar», apagado de fábrica). Ya viene propuesto y
// se corrige tocando. Nunca detiene el cobro: lo que no cuadra se dice, y se cobra igual.

const gaveta = enEsteAparato('morphiqpos-cobro-gaveta', (v) => v === true)
export const useGavetaDelCobro = gaveta.usa
type Lado = keyof Billetes

/** `recibido` y `cambio`, en pesos. `alRecibir`: lo que suman los billetes que se tocaron. */
export function useBilletes({ recibido, cambio, alRecibir }: { recibido: number; cambio: number; alRecibir: (monto: number) => void }) {
  const [dieron, setDieron] = useState<Piezas>(NINGUNA)
  // Lo corregido vale para ese cambio: si el monto cambia, se propone otra vez.
  const [dio, setDio] = useState<{ de: number; piezas: Piezas } | null>(null)
  const suyos = cuantasSon(dieron) > 0 && valeEn(dieron) === recibido
  const entra = suyos ? dieron : loQueDieron(recibido)
  const sale = dio?.de === cambio ? dio.piezas : repartir(cambio)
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
    sumar,
    limpiar() {
      setDieron(NINGUNA)
      setDio(null)
    },
    /** Lo que se guarda con el cobro. Sin saber con qué pagaron, nada. */
    anota: (): Billetes | undefined => (cuantasSon(entra) ? { entra, sale } : undefined),
  }
}
type LosBilletes = ReturnType<typeof useBilletes>

export function ConBilletes({ b, recibido, cambio }: { b: LosBilletes; recibido: number; cambio: number }) {
  const abierta = gaveta.usa()
  const [lado, setLado] = useState<Lado>('entra')
  const [elegida, setElegida] = useState<number | null>(null)
  const cual: Lado = cambio > 0 ? lado : 'entra'
  const hay = cuantasSon(b.entra) > 0
  const mal = hay && b.deMas !== 0 ? `Diste ${enDinero(Math.abs(b.deMas))} de ${b.deMas > 0 ? 'más' : 'menos'}` : ''
  return (
    <div className="cb">
      <Gaveta
        abierta={abierta}
        alAbrir={(v) => gaveta.guarda(() => v)}
        aviso={mal}
        resumen={
          hay && (
            <>
              <span className="sr-only">{`Dieron ${enPalabras(b.entra)}${cuantasSon(b.sale) ? `. De cambio, ${enPalabras(b.sale)}` : ''}`}</span>
              <EnChico piezas={b.entra} />
              {cuantasSon(b.sale) > 0 && (
                <>
                  <i aria-hidden>→</i>
                  <EnChico piezas={b.sale} />
                </>
              )}
            </>
          )
        }
      >
        <Segmentado
          etiqueta="Qué se anota"
          talla="md"
          valor={cual}
          alCambiar={setLado}
          deshabilitado={cambio <= 0}
          opciones={[
            { value: 'entra', label: recibido > 0 ? `Dieron ${enDinero(recibido)}` : 'Dieron' },
            { value: 'sale', label: cambio > 0 ? `Das ${enDinero(cambio)}` : 'Sin cambio' },
          ]}
        />
        <Cajon etiqueta={cual === 'entra' ? 'Con qué billetes pagaron' : 'Qué diste de cambio'} piezas={b[cual]} elegida={elegida} alElegir={setElegida} alSumar={(valor, n) => b.sumar(cual, valor, n)} />
      </Gaveta>
      <p role="status" className="sr-only">
        {mal && `${mal}. Se anota así.`}
      </p>
    </div>
  )
}
