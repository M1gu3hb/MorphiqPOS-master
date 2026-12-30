import { MoneyExchange01Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { conPieza, cuantasSon, deMasEnElCambio, enPalabras, NINGUNA, valeEn, type Billetes } from '~/data/billetes'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { losCambiados } from '~/site/datos/billetes-vivos'
import { delMotor } from '~/site/datos/caja-del-motor'
import { gestos, useGesto, useSesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'
import { Boton } from '~/ui/controles'
import { revisarYa, useSiPaso, yaSeDijo } from '~/ui/en-duda'

import { DosMontones, type Dicho, type LosBilletes } from './billetes'

// UN BILLETE POR OTROS, en la hoja de lo que entra y sale: el cliente quiere cambio, o la caja se quedó sin él. Entra lo mismo que sale,
// y lo que debe haber no se mueve. Es la gaveta de Cobrar, sin proponer nada. Sólo con el motor y si se anotan billetes. Lo que la caja
// no tiene lo dice el servidor, sin decir cuánto hay.

const DICHO: Dicho = { entrega: 'Entran', vuelve: 'Salen', conCuales: 'Cuáles entran', cambio: 'Cuáles salen', mal: 'Salen', sinNada: 'Salen' }
const VACIO: Billetes = { entra: NINGUNA, sale: NINGUNA }

/** Lo que falta para que valgan lo mismo. `null`: ya. */
export function comoVaElCambio({ entra, sale }: Billetes): string | null {
  const vale = valeEn(entra)
  if (!vale) return 'Toca los que entran.'
  if (!cuantasSon(sale)) return `Toca los que salen: tienen que sumar ${enDinero(vale)}.`
  const deMas = deMasEnElCambio(sale, vale)
  if (deMas === 0) return null
  return deMas > 0 ? `Salen ${enDinero(deMas)} de más.` : `Faltan ${enDinero(-deMas)} por salir.`
}

function deshacer({ entra, sale }: Billetes, caja: string) {
  const alReves = losCambiados({ entra: sale, sale: entra })
  if (!alReves) return avisar({ titulo: 'Ya no se puede deshacer', detalle: 'Aquí ya no se anota con qué billetes se paga', tono: 'alerta' })
  // Si no se pudo, lo dice el vigía con un aviso (site/datos/vigia.ts).
  void delMotor?.cambiarBilletes(alReves, caja).then(() => {
    momento('deshacer')
    avisar({ titulo: 'Cambio de billetes deshecho', icono: Undo02Icon })
  })
}

export function useCambioDeBilletes(abierta: boolean, alCerrar: () => void) {
  const caja = useSesion().turno?.folio ?? ''
  const gesto = useGesto('cambiarBilletes', caja)
  const [van, setVan] = useState(VACIO)
  /** Se corrige lo que se iba a cambiar: el «no» de antes ya no es de esto. */
  const callar = () => gestos.olvidarElNo('cambiarBilletes', caja)
  useEffect(() => {
    if (!abierta) return
    setVan(VACIO)
    gestos.olvidarElNo('cambiarBilletes', caja)
  }, [abierta, caja])
  useSiPaso(gesto, () => abierta && alCerrar())
  const falta = comoVaElCambio(van)
  const enDuda = gesto?.fase === 'nose'
  const hacer = (boton: HTMLElement) => {
    if (enDuda) return revisarYa()
    const listos = losCambiados(van)
    if (falta || !listos) return
    void delMotor?.cambiarBilletes(listos, caja).then(() => {
      momento('movimiento', { desde: boton })
      alCerrar()
      avisar({ titulo: 'Billetes cambiados', detalle: `Entró ${enPalabras(van.entra)} y salió ${enPalabras(van.sale)}`, icono: MoneyExchange01Icon, accion: { texto: 'Deshacer', alHacer: () => deshacer(van, caja) } })
    }, yaSeDijo)
  }
  const b: LosBilletes = {
    ...van,
    // Lo que falta se dice abajo, junto al botón.
    deMas: 0,
    seAnotan: true,
    sumar(lado, valor, n) {
      callar()
      setVan((x) => ({ ...x, [lado]: conPieza(x[lado], valor, (x[lado][valor] ?? 0) + n) }))
    },
    limpiar: () => setVan(VACIO),
    anota: () => van,
  }
  return { b, falta, enDuda, hacer, noPaso: enDuda || gesto?.fase === 'no' ? `${enDuda ? 'No sabemos si se anotó. ' : ''}${gesto!.porque}` : null, enviando: gesto?.fase === 'enviando' }
}
type Cambio = ReturnType<typeof useCambioDeBilletes>

export function LosQueCambian({ c: { b } }: { c: Cambio }) {
  const [abierta, setAbierta] = useState(true)
  const vale = valeEn(b.entra)
  return <DosMontones b={b} recibido={vale} cambio={vale} dicho={DICHO} abierta={abierta} alAbrir={setAbierta} />
}

export function PieDelCambio({ c }: { c: Cambio }) {
  return (
    <>
      <p className={`a-etiqueta mr-auto min-w-0 text-pretty${c.noPaso ? ' text-alerta' : ''}`} role="status">
        {c.noPaso ?? c.falta ?? 'El cajón queda con lo mismo.'}
      </p>
      <Boton disabled={c.falta !== null && !c.enDuda} aria-busy={c.enviando || undefined} onClick={(e) => c.hacer(e.currentTarget)}>
        {c.enDuda ? 'Revisar' : 'Cambiar billetes'}
      </Boton>
    </>
  )
}
