import { useEffect, useState } from 'react'

import { mxn } from '~/data/restaurante'
import { delMotor } from '~/site/datos/caja-del-motor'
import type { PorAclararAqui } from '~/site/datos/traducir-corte'
import { laMesa } from '~/site/nombres'
import { useGesto, type NoPaso, type PorAclarar } from '~/site/sesion'
import { Boton } from '~/ui/controles'
import { EnDuda, yaSeDijo } from '~/ui/en-duda'
import { Hoja } from '~/ui/hoja'
import { Motivos } from '~/ui/motivos'

const lugar = (x: { mesa: number; lugar?: string }) => x.lugar ?? laMesa(x.mesa)

const COMO_SE_ARREGLO = ['Se regresó al cliente', 'Se cobró de otra forma', 'El banco no lo cobró'] as const

/** Quien lo arregló dice cómo: no mueve dinero, quita el aviso y queda escrito. Sólo con el motor. */
function YaSeArreglo({ x }: { x: PorAclararAqui & { id: string } }) {
  const [abierta, setAbierta] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const gesto = useGesto('arreglarTerminal', x.id)
  useEffect(() => {
    if (abierta) setMotivo(null)
  }, [abierta])
  const arreglar = () => {
    if (motivo) void delMotor?.arreglarTerminal(x.id, motivo).then(() => setAbierta(false), yaSeDijo)
  }
  return (
    <>
      <Boton tono="secundario" talla="chico" className="mx-auto mt-2.5 flex" onClick={() => setAbierta(true)}>
        Ya se arregló
      </Boton>
      <Hoja
        abierta={abierta}
        alCerrar={() => setAbierta(false)}
        titulo="¿Cómo se arregló?"
        nota={`${mxn(x.monto)} con tarjeta en ${lugar(x)}, ${x.hora}. Queda anotado.`}
        pie={
          <>
            {gesto?.fase === 'no' && (
              <p className="a-etiqueta mr-auto min-w-0 text-pretty text-alerta" role="alert">
                {gesto.porque}
              </p>
            )}
            <Boton disabled={!motivo || gesto?.fase === 'nose'} aria-busy={gesto?.fase === 'enviando' || undefined} onClick={arreglar}>
              Guardar
            </Boton>
          </>
        }
      >
        <Motivos titulo="Qué pasó" opciones={COMO_SE_ARREGLO} valor={motivo as (typeof COMO_SE_ARREGLO)[number] | null} alElegir={setMotivo} />
        <EnDuda gesto={gesto} que="No sabemos si se guardó." />
      </Hoja>
    </>
  )
}

/** En Corte, lo que falta aclarar de la terminal: lo que el banco aprobó y no es de ninguna venta, y los cobros que alguien dijo que no pasaron. */
export function PorAclararDeLaTerminal({ aprobados, dichos }: { aprobados: readonly PorAclararAqui[]; dichos: readonly NoPaso[] }) {
  return (
    <>
      {aprobados.map((x, i) => (
        <div key={x.id ?? i} className="a-etiqueta mb-4 text-center text-pretty text-alerta">
          Por aclarar: {mxn(x.monto)} con tarjeta en {lugar(x)}, {x.hora}. {x.dijo ? `El banco lo aprobó tarde; ${x.dijo.quien} dijo a las ${x.dijo.hora} que no pasó.` : 'El banco lo aprobó y su cuenta ya no estaba.'} No va en la venta.
          {delMotor && x.id !== undefined && <YaSeArreglo x={{ ...x, id: x.id }} />}
        </div>
      ))}
      {dichos.map((x) => (
        <p key={x.id} className="a-etiqueta mb-4 text-center text-pretty">
          {mxn(x.monto)} con tarjeta en {lugar(x)}: la terminal no contestó y {x.quien} dijo a las {x.hora} que no pasó.
        </p>
      ))}
    </>
  )
}
/** Lo mismo, para el papel del corte. */
export const enElPapel = (x: PorAclarar | NoPaso) => ({
  concepto: [x.lugar ?? `Mesa ${x.mesa}`, 'quien' in x ? `${x.quien} ${x.hora}` : x.dijo && `${x.dijo.quien} dijo que no`].filter(Boolean).join(', '),
  monto: x.monto,
})
