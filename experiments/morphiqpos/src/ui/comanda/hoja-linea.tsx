import { Cancel01Icon, GiftIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { nombreDe, platillo as platilloDe, resumenDe, unitarioDe, valorDe, type Linea } from '~/data/menu'
import { enDinero, mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { useMotivos } from '~/site/catalogo'
import { MOTOR } from '~/site/datos/encendido'
import { conGerencia, siAutoriza } from '~/site/gerencia'
import { usePersona } from '~/site/persona'
import { pideCancelar } from '~/site/reglas-caja'
import { laMesa, mesaEnFrase } from '~/site/nombres'
import { cancelarLinea, editarLinea, marcarDespues, nombreDeMesa, ponerCortesia, regresable } from '~/site/sesion'

import { quienFirma } from '../autorizar'
import { avisar } from '../aviso'
import { Boton, Segmentado } from '../controles'
import { conElDescuento } from '../cuenta/descuento-avisa'
import { Contador, FilaInterruptor } from '../entradas'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'
import { BotonElegido, Grupos, useEleccion } from './eleccion'

// UNA LÍNEA DE LA COMANDA, ABIERTA. Lo que se puede hacer con ella depende de dónde va:
//  · Por enviar: se edita (opciones y nota para cocina) y se puede dejar para después («va después»: se queda aquí
//    cuando sale lo demás). Antes había que quitarla y volver a ponerla.
//  · En cocina o servida: ya no se edita. Se cancela (con su porqué; cocina la ve tachada) o se vuelve cortesía (no se
//    cobra). Las dos cosas bajan la cuenta, así que las autoriza gerencia con su PIN y quedan en el reporte.

const darCortesia = (mesa: number, l: Linea, motivo: string) => siAutoriza({ que: `Cortesía: ${l.cantidad} × ${nombreDe(l)}, ${mesaEnFrase(mesa)}`, cifra: -valorDe(l), motivo }, (autorizo) => ponerCortesia(mesa, l.id, { motivo, autorizo }, quienFirma()))

/** «Deshacer» de haberla quitado: vuelve a bajar la cuenta, así que gerencia la vuelve a autorizar. */
export async function reponerCortesia(mesa: number, l: Linea, { motivo }: NonNullable<Linea['cortesia']>) {
  await darCortesia(mesa, l, motivo)
}

export function HojaLinea({ linea, mesa, hecha = false, alCerrar }: { linea: Linea | null; mesa: number; /** Cocina ya la terminó. */ hecha?: boolean; alCerrar: () => void }) {
  // La última línea que se abrió se queda mientras la hoja se cierra (y si la línea desaparece al cancelarla).
  const [vista, setVista] = useState(linea)
  useEffect(() => {
    if (linea) setVista(linea)
  }, [linea])
  if (!vista) return null
  return vista.enviada ? (
    <Enviada key={vista.id} l={vista} mesa={mesa} hecha={hecha} abierta={!!linea} alCerrar={alCerrar} />
  ) : (
    <PorEnviar key={vista.id} l={vista} mesa={mesa} abierta={!!linea} alCerrar={alCerrar} />
  )
}

function PorEnviar({ l, mesa, abierta, alCerrar }: { l: Linea; mesa: number; abierta: boolean; alCerrar: () => void }) {
  const p = platilloDe(l.platillo)
  const e = useEleccion(p, l)
  const [despues, setDespues] = useState(!!l.despues)
  const guardar = () => {
    editarLinea(mesa, l.id, e.opciones, e.nota.trim() || undefined, e.como)
    marcarDespues(mesa, l.id, despues)
    alCerrar()
  }
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={p.nombre}
      nota={`Por enviar · ${l.cantidad} × ${enDinero(e.opciones === l.opciones && e.como.medida === l.medida && e.como.peso === l.peso ? unitarioDe(l) / 100 : e.importe)}`}
      pie={
        <>
          <p className="a-etiqueta mr-auto min-w-0 text-pretty">Cocina la recibe como quede aquí.</p>
          <BotonElegido e={e} onClick={guardar}>
            Guardar
          </BotonElegido>
        </>
      }
    >
      <div className="grid gap-2">
        <Grupos p={p} e={e} />
        <div className="mt-3 border-t border-raya pt-1.5">
          <FilaInterruptor activo={despues} alCambiar={setDespues} titulo="Va después" nota="Se queda en la comanda cuando mandes lo demás. Sale cuando la envíes." />
        </div>
      </div>
    </Hoja>
  )
}

const QUE = [
  // «Cancelar» a secas se leía como cerrar la hoja (junto a la X).
  { value: 'cancelar', label: 'Cancelar platillo' },
  { value: 'cortesia', label: 'Cortesía' },
] as const

function Enviada({ l, mesa, hecha, abierta, alCerrar }: { l: Linea; mesa: number; hecha: boolean; abierta: boolean; alCerrar: () => void }) {
  const p = platilloDe(l.platillo)
  const persona = usePersona()
  const [que, setQue] = useState<(typeof QUE)[number]['value']>('cancelar')
  const [cuantas, setCuantas] = useState(1)
  const [motivo, setMotivo] = useState<string | null>(null)
  const motivos = useMotivos(que)
  const detalle = resumenDe(l)
  const unidad = unitarioDe(l) / 100
  const baja = que === 'cancelar' ? unidad * Math.min(cuantas, l.cantidad) : valorDe(l)
  const esGerencia = persona?.rol === 'duena'
  /** «Cajas»: lo ya enviado sólo lo cancela gerencia, y no es quien está. */
  const soloGerencia = que === 'cancelar' && pideCancelar() === 'no'

  const cancelar = async (boton: HTMLElement) => {
    if (!motivo) return
    const k = Math.min(cuantas, l.cantidad)
    const regresa = regresable(mesa, l.id)
    const firma = await siAutoriza({ que: `Cancelar ${k} × ${nombreDe(l)} de ${laMesa(mesa)}`, cifra: -baja, motivo }, (autorizo) => cancelarLinea(mesa, l.id, k, { motivo, quien: quienFirma(), autorizo }))
    if (firma === null) return
    momento('cancelado', { desde: boton })
    alCerrar()
    avisar(conElDescuento({ titulo: `${k} × ${p.nombre} cancelado`, detalle: `${nombreDeMesa(mesa)} · −${mxn(baja)} · autorizó ${firma}`, tono: 'alerta', icono: Cancel01Icon, accion: regresa && { texto: 'Deshacer', alHacer: () => void regresarla(k, regresa) } }))
  }
  /** Vuelve a cobrarse y a cocina. La cuenta sube, así que sólo pide PIN si el servidor lo dice. */
  const regresarla = async (k: number, regresa: () => Promise<void>) => {
    if (await conGerencia({ que: `Regresar ${k} × ${nombreDe(l)} a ${laMesa(mesa)}`, cifra: baja }, true, regresa)) momento('deshacer')
  }
  const cortesia = async (boton: HTMLElement) => {
    if (!motivo) return
    const firma = await darCortesia(mesa, l, motivo)
    if (firma === null) return
    momento('descuento', { desde: boton })
    alCerrar()
    avisar(conElDescuento({ titulo: `Cortesía · ${p.nombre}`, detalle: `${nombreDeMesa(mesa)} · −${mxn(baja)} · autorizó ${firma}`, icono: GiftIcon, accion: { texto: 'Deshacer', alHacer: () => void cobrarla() } }))
  }
  /** Deja de ser cortesía. No baja la cuenta: la sube. Aun así, el servidor puede pedir que lo autorice gerencia. */
  const cobrarla = async () => {
    const poner = () => ponerCortesia(mesa, l.id, null, quienFirma())
    if (!MOTOR) return poner(), true
    return conGerencia({ que: `Quitar la cortesía: ${l.cantidad} × ${nombreDe(l)}, ${mesaEnFrase(mesa)}`, cifra: valorDe(l) }, true, poner)
  }
  const quitarCortesia = async () => {
    const antes = l.cortesia
    const volvio = cobrarla()
    if (MOTOR && !(await volvio)) return
    momento('deshacer')
    alCerrar()
    avisar({ titulo: `${p.nombre} vuelve a la cuenta`, detalle: `${nombreDeMesa(mesa)} · ${mxn(valorDe(l))}`, icono: GiftIcon, accion: antes ? { texto: 'Deshacer', alHacer: () => void reponerCortesia(mesa, l, antes) } : undefined })
  }

  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo={p.nombre}
      nota={[`${l.cantidad} × ${enDinero(unidad)}`, detalle, hecha ? 'ya está en la bolsa' : 'ya salió a cocina'].filter(Boolean).join(' · ')}
      pie={
        l.cortesia ? (
          <>
            <p className="a-etiqueta mr-auto min-w-0 text-pretty">Volverá a cobrarse.</p>
            <Boton onClick={quitarCortesia}>Quitar cortesía</Boton>
          </>
        ) : (
          <>
            <p className="a-etiqueta mr-auto min-w-0 text-pretty" role="status">
              {soloGerencia ? 'Sólo gerencia cancela lo ya enviado.' : !motivo ? 'Elige el motivo: queda en el reporte.' : esGerencia ? 'Queda anotado con tu nombre.' : 'Lo autoriza gerencia con su PIN.'}
            </p>
            {que === 'cancelar' ? (
              <Boton disabled={!motivo || soloGerencia} onClick={(e) => cancelar(e.currentTarget)}>
                Cancelar {Math.min(cuantas, l.cantidad) === 1 ? '1 platillo' : `${Math.min(cuantas, l.cantidad)} platillos`}
              </Boton>
            ) : (
              <Boton disabled={!motivo} onClick={(e) => cortesia(e.currentTarget)}>
                Hacer cortesía
              </Boton>
            )}
          </>
        )
      }
    >
      {l.cortesia ? (
        <p className="text-[0.9375rem] text-pretty">
          Es cortesía: <span className="font-medium">{l.cortesia.motivo}</span>
          <span className="text-suave"> · autorizó {l.cortesia.autorizo}</span>. No se cobra ({mxn(valorDe(l))}).
        </p>
      ) : (
        <div className="grid gap-5">
          <Segmentado
            etiqueta="Qué hacer con el platillo"
            opciones={QUE}
            valor={que}
            alCambiar={(q) => {
              setQue(q)
              setMotivo(null)
            }}
            talla="md"
            className="w-fit"
          />
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p key={que} className="a-cambia min-w-0 flex-1 text-[0.9375rem] text-pretty">
              {que === 'cancelar' ? (hecha ? 'Ya está hecho: sale de la cuenta y se pierde.' : 'Sale de la cuenta y cocina lo ve tachado.') : 'Se sirve y no se cobra.'}{' '}
              <span className="text-suave">
                La cuenta baja{' '}
                <span key={baja} className="a-brinca inline-block font-medium text-tinta tabular-nums">
                  {mxn(baja)}
                </span>
                .
              </span>
            </p>
            {que === 'cancelar' && l.cantidad > 1 && <Contador etiqueta="Cuántos se cancelan" valor={Math.min(cuantas, l.cantidad)} min={1} max={l.cantidad} alCambiar={setCuantas} />}
          </div>
          <Motivos key={que} opciones={motivos} valor={motivo} alElegir={setMotivo} />
        </div>
      )}
    </Hoja>
  )
}
