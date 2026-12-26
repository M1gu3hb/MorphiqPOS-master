import { MoneySend01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { PROPINAS_PAGADAS } from '~/data/caja'
import type { PropinaDe } from '~/data/cierre'
import { mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { pideSalida } from '~/site/reglas-caja'
import { delMotor } from '~/site/datos/caja-del-motor'
import { conGerencia } from '~/site/gerencia'
import { personaActual } from '~/site/persona'
import { deshacerMovimiento, esDeGesto, registrarMovimiento, useGesto, useSesion } from '~/site/sesion'
import { deshacer } from '~/ui/caja'
import { pedirAutorizacion, quienFirma } from '~/ui/autorizar'
import { avisar } from '~/ui/aviso'
import { Boton } from '~/ui/controles'
import { EnDuda } from '~/ui/en-duda'
import { Hoja } from '~/ui/hoja'
import { Motivos } from '~/ui/motivos'
import { Repartir } from '~/ui/repartir'

const centavos = (n: number) => Math.round(n * 100) / 100
const porDarDe = (a: readonly PropinaDe[]) => centavos(a.reduce((t, p) => t + p.falta, 0))

/** Lo mismo con el motor: un solo envío, con el PIN de quien autoriza, y no sale nada si no salen todas. */
async function conElMotor(asunto: Parameters<typeof conGerencia>[0], hacer: () => unknown): Promise<boolean> {
  try {
    if (!(await conGerencia(asunto, personaActual()?.rol === 'duena', hacer))) return false
  } catch (e) {
    if (!esDeGesto(e)) throw e
    avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta', icono: MoneySend01Icon })
    return false
  }
  momento('movimiento')
  return true
}

/** Da la propina a una persona o a varias, del cajón y con un solo PIN. */
export async function entregarPropinas(a: readonly PropinaDe[], caja: string) {
  const monto = centavos(a.reduce((t, p) => t + p.falta, 0))
  if (delMotor) {
    const { darPropinas } = delMotor
    const suyas = a.filter((p) => p.id !== undefined)
    return void (await conElMotor({ que: suyas.length === 1 ? `Propina de ${suyas[0]!.nombre}` : 'Todas las propinas', detalle: `Sale de ${caja}`, cifra: -monto }, () => darPropinas(suyas)))
  }
  const pide = pideSalida(PROPINAS_PAGADAS, Math.round(monto * 100)) === 'pin'
  const quien = pide ? await pedirAutorizacion({ que: a.length === 1 ? `Propina de ${a[0]!.nombre}` : 'Todas las propinas', detalle: `Sale de ${caja}`, cifra: -monto }) : null
  if (pide && !quien) return
  const noSalieron = a.filter((p) => registrarMovimiento(PROPINAS_PAGADAS, -p.falta, quienFirma(), quien?.corto, p.nombre) === null)
  if (noSalieron.length) avisar({ titulo: `No salió la propina de ${noSalieron.map((p) => p.nombre).join(', ')}`, detalle: 'Revisa cuánto hay en el cajón y cuánto se debe.', tono: 'alerta', icono: MoneySend01Icon })
  if (noSalieron.length === a.length) return
  momento('movimiento')
}

/** La que nadie atendió: se dice de quién es, y ya se le puede dar. Sólo con el motor. */
function DecirDeQuien({ abierta, alCerrar, monto }: { abierta: boolean; alCerrar: () => void; monto: number }) {
  const [quien, setQuien] = useState<string | null>(null)
  const [equipo, setEquipo] = useState(() => delMotor?.elEquipo() ?? [])
  const gesto = useGesto('ponerleDueno', 'sin-mesero')
  useEffect(() => {
    if (!abierta || !delMotor) return
    const { elEquipo, traerEquipo } = delMotor
    setQuien(null)
    void traerEquipo().then(() => setEquipo(elEquipo()))
  }, [abierta])
  const suyo = equipo.find((e) => e.nombre === quien)
  const poner = async () => {
    if (!suyo || !delMotor) return
    const { corteVivo, ponerleDueno } = delMotor
    const cuentas = corteVivo().suya?.propinas.sinAsignar.map((x) => x.cuentaId) ?? []
    if (cuentas.length === 0 || (await conElMotor({ que: `La propina es de ${suyo.nombre}`, cifra: monto }, () => ponerleDueno(cuentas, suyo.id)))) alCerrar()
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="¿De quién es esta propina?"
      nota={`${mxn(monto)} de cuentas que no tenían mesero.`}
      pie={
        <Boton disabled={!suyo || gesto?.fase === 'nose'} aria-busy={gesto?.fase === 'enviando' || undefined} onClick={() => void poner()}>
          {suyo ? `Es de ${suyo.nombre}` : 'Elige de quién es'}
        </Boton>
      }
    >
      <Motivos titulo="Quién" opciones={equipo.map((e) => e.nombre)} valor={quien} alElegir={setQuien} />
      <EnDuda gesto={gesto} que="No sabemos si quedó." />
    </Hoja>
  )
}

/** La propina de cada quien: cuánto le toca, y dársela. Es de quien atendió la mesa, no de quien cobró. */
export function Propinas({ personas, cocina, alCambiar, enCajon, caja }: { personas: readonly PropinaDe[]; cocina: number; alCambiar: (v: number) => void; /** `null`: quien cuenta todavía no lo ve; si no alcanza, lo dice el servidor. */ enCajon: number | null; caja: string }) {
  const { turno } = useSesion()
  const gesto = useGesto('entregarPropinas', turno?.folio ?? '')
  const [deQuien, setDeQuien] = useState(false)
  const hay = enCajon ?? Infinity
  const faltan = personas.filter((p) => p.falta > 0)
  /** Con el motor, la que no tiene mesero primero necesita dueño. */
  const listas = delMotor ? faltan.filter((p) => p.id !== undefined) : faltan
  const juntas = centavos(listas.reduce((t, p) => t + p.falta, 0))
  const sinDueno = centavos(porDarDe(faltan) - juntas)
  const quieto = gesto !== undefined && gesto.fase !== 'no'
  const total = centavos(personas.reduce((t, p) => t + p.toca, 0))
  const porDar = porDarDe(faltan)
  // Con una entregada ya no se mueve el reparto: a esa persona le tocaría otra cosa.
  const empezo = personas.some((p) => p.entregada > 0)
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-[1.375rem] font-light tracking-[-0.025em]">Propinas</h2>
        <p className="a-etiqueta">{porDar > 0 ? <>Por entregar <span className="font-medium text-tinta tabular-nums">{mxn(porDar)}</span></> : total > 0 ? 'Todas entregadas' : 'Nadie dejó propina todavía'}</p>
      </div>
      {total > 0 && (
        <div inert={empezo}>
          <Repartir className="mt-5" valor={cocina} alCambiar={alCambiar} total={total} izquierda="Cocina" derecha="Piso" etiqueta="Parte de la propina para cocina" />
        </div>
      )}
      <ul className="pr-gente">
        {personas.map((p) => (
          <li key={p.id ?? p.nombre} data-lista={p.falta === 0 ? '' : undefined}>
            <span>
              <strong>{p.nombre}</strong>
              {(p.cuentas > 0 || p.deAntes) && <small>{[p.cuentas > 0 && (p.cuentas === 1 ? '1 cuenta' : `${p.cuentas} cuentas`), p.deAntes && `${mxn(p.deAntes)} de antes`].filter(Boolean).join(' · ')}</small>}
            </span>
            <span className="tabular-nums">{mxn(p.falta || p.toca)}</span>
            {p.falta > 0 && !listas.includes(p) ? (
              <Boton tono="secundario" talla="chico" onClick={() => setDeQuien(true)}>
                Decir de quién
              </Boton>
            ) : p.falta > 0 ? (
              <Boton tono="secundario" talla="chico" disabled={p.falta > hay || quieto} onClick={() => void entregarPropinas([p], caja)}>
                Entregar
              </Boton>
            ) : (
              <span className="pr-ya">
                Entregada
                {p.ultima && (
                  <Boton
                    tono="secundario"
                    talla="chico"
                    onClick={() => {
                      if (delMotor) return void deshacer(p.ultima!)
                      momento('deshacer')
                      deshacerMovimiento(p.ultima!, quienFirma())
                    }}
                  >
                    Deshacer
                  </Boton>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {listas.length > 1 && (
        <Boton tono="secundario" disabled={juntas > hay || quieto} onClick={() => void entregarPropinas(listas, caja)}>
          Entregar todas
        </Boton>
      )}
      <EnDuda gesto={gesto} que="No sabemos si la propina se entregó." />
      {delMotor && <DecirDeQuien abierta={deQuien} alCerrar={() => setDeQuien(false)} monto={sinDueno} />}
      {juntas > hay && listas.length > 1 && <p className="a-etiqueta mt-3">En el cajón no alcanza para todas.</p>}
    </>
  )
}
