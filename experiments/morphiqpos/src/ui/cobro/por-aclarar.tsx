import { useEffect, useState } from 'react'

import { mxn } from '~/data/restaurante'
import { delMotor } from '~/site/datos/caja-del-motor'
import { noPasoEnPapel, type NoPasoAqui, type PorAclararAqui, type SinSaberse } from '~/site/datos/traducir-corte'
import { laMesa } from '~/site/nombres'
import { usePersona } from '~/site/persona'
import { puede } from '~/site/routes'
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
      <Boton tono="secundario" talla="chico" onClick={() => setAbierta(true)}>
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

/** «a las 13:05», o «ayer a las 13:05». */
const cuando = (x: NoPasoAqui) => `${x.dia ? `${x.dia} ` : ''}a las ${x.hora}`

/** La que nadie ha dicho si pasó: cuánto, dónde, quién y a qué hora. */
export const nadieHaDicho = (x: SinSaberse) => `${mxn(x.monto)} con tarjeta en ${lugar(x)}: ${x.quien} la mandó a la terminal ${cuando(x)} y nadie ha dicho si pasó.`

/** Quien puede cobrar la buscó en la terminal y no está: queda firmado, y sale de las que faltan por aclarar. Sólo con el motor. */
function DecirQueNoPaso({ x }: { x: SinSaberse }) {
  const [abierta, setAbierta] = useState(false)
  const gesto = useGesto('tarjetaNoPaso', `${x.cuentaId} ${x.referencia}`)
  const firmar = () => {
    if (!delMotor) return
    const { tarjetaNoPaso, traerCorte } = delMotor
    void tarjetaNoPaso({ cuentaId: x.cuentaId, referencia: x.referencia, montoCentavos: x.centavos }, x.lugar ? 'un pedido para llevar' : laMesa(x.mesa)).then(() => {
      setAbierta(false)
      // Si no llega, lo repite el vigía (site/datos/vigia.ts).
      return traerCorte().catch(() => undefined)
    }, yaSeDijo)
  }
  return (
    <>
      <Boton tono="secundario" talla="chico" onClick={() => setAbierta(true)}>
        No pasó
      </Boton>
      <Hoja
        abierta={abierta}
        alCerrar={() => setAbierta(false)}
        titulo="No se sabe si pasó el cobro"
        nota={`${mxn(x.monto)} con tarjeta en ${lugar(x)}, ${cuando(x)}`}
        pie={
          <>
            {gesto?.fase === 'no' && (
              <p className="a-etiqueta mr-auto min-w-0 text-pretty text-alerta" role="alert">
                {gesto.porque}
              </p>
            )}
            <Boton tono="secundario" disabled={gesto?.fase === 'nose'} aria-busy={gesto?.fase === 'enviando' || undefined} onClick={firmar}>
              No pasó
            </Boton>
            <Boton onClick={() => setAbierta(false)}>Dejarlo pendiente</Boton>
          </>
        }
      >
        <p className="text-[0.9375rem] text-pretty">
          Búscalo en la terminal: su referencia es <span className="font-medium tabular-nums">{x.referencia}</span>. Si pasó, déjalo pendiente y toca «Ya pasó» en el aparato que lo mandó. Si no pasó, queda escrito que lo dijiste tú.
        </p>
        <EnDuda gesto={gesto} que="No sabemos si se guardó." />
      </Hoja>
    </>
  )
}

/** En Corte, lo que falta aclarar de la terminal: lo que el banco aprobó y no es de ninguna venta, los cobros que alguien dijo que no pasaron y los que nadie ha dicho (`pendientes`, sólo con el motor). */
export function PorAclararDeLaTerminal({ aprobados, dichos, pendientes = [] }: { aprobados: readonly PorAclararAqui[]; dichos: readonly NoPasoAqui[]; pendientes?: readonly SinSaberse[] }) {
  const cobra = puede(usePersona()?.rol ?? 'cocina', 'cobrar')
  return (
    <>
      {aprobados.map((x, i) => (
        <div key={x.id ?? i} className="mb-4 grid justify-items-center gap-2.5 text-center">
          <p className="a-etiqueta text-pretty text-alerta">
            Por aclarar: {mxn(x.monto)} con tarjeta en {lugar(x)}, {x.hora}. {x.dijo ? `El banco lo aprobó tarde; ${x.dijo.quien} dijo a las ${x.dijo.hora} que no pasó.` : 'El banco lo aprobó y su cuenta ya no estaba.'} No va en la venta.
          </p>
          {delMotor && x.id !== undefined && <YaSeArreglo x={{ ...x, id: x.id }} />}
        </div>
      ))}
      {dichos.map((x) => (
        <p key={x.id} className="a-etiqueta mb-4 text-center text-pretty">
          {mxn(x.monto)} con tarjeta en {lugar(x)}: la terminal no contestó y {x.quien} dijo {cuando(x)} que no pasó.
        </p>
      ))}
      {pendientes.map((x) => (
        <div key={x.id} className="mb-4 grid justify-items-center gap-2.5 text-center">
          <p className="a-etiqueta text-pretty text-alerta">{nadieHaDicho(x)}</p>
          {/* La de este aparato se dice en Cobrar, donde sigue. */}
          {cobra && delMotor && !delMotor.laTieneEsteAparato(x.referencia) && <DecirQueNoPaso x={x} />}
        </div>
      ))}
    </>
  )
}
/** Lo mismo, para el papel del corte. */
export const enElPapel = (x: PorAclarar | NoPaso) =>
  'quien' in x ? noPasoEnPapel(x) : { concepto: [x.lugar ?? `Mesa ${x.mesa}`, x.dijo && `${x.dijo.quien} dijo que no`].filter(Boolean).join(', '), monto: x.monto }
