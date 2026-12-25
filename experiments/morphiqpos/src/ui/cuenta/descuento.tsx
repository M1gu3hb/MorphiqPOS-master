import { Discount01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { conIva } from '~/data/iva'
import { mxn, mxn0 } from '~/data/restaurante'
import { pasaDelTope, topeDe } from '~/data/ventas'
import { momento } from '~/momentos'
import { useMotivos } from '~/site/catalogo'
import { MOTOR } from '~/site/datos/encendido'
import { conGerencia, siAutoriza } from '~/site/gerencia'
import { personaActual, usePersona } from '~/site/persona'
import { laMesa, mesaEnFrase } from '~/site/nombres'
import { brutoDe, centavos, ivaDe, montoDescuento, nombreDeMesa, pctDescuento, ponerDescuento, sesion, useSesion, type Descuento } from '~/site/sesion'
import { useVentaGuardada, ventaGuardada } from '~/site/venta-guardada'

import { quienFirma } from '../autorizar'
import { avisar } from '../aviso'
import { cx } from '../base'
import { Boton, Segmentado } from '../controles'
import { Teclado, teclear } from '../entradas'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'
import { Tecleada, vistoDe } from '../tecleada'

// El descuento a toda la cuenta: un porcentaje o un monto, con su porqué. Hasta el tope de su puesto (Ventas y
// cobro) lo aplica quien cobra; arriba de eso, lo autoriza gerencia con su PIN. La hoja lo dice antes de tocar el botón.

const TIPOS = [
  { value: 'pct', label: 'Porcentaje' },
  { value: 'monto', label: 'Monto' },
] as const
const RAPIDOS = { pct: [5, 10, 15, 20], monto: [50, 100, 200, 500] } as const
export const pctTexto = (n: number) => `${n.toLocaleString('es-MX', { maximumFractionDigits: 1 })}\u00a0%`
/** Cómo se dice un descuento en una línea: «10 %» o «$100». */
export const nombreDescuento = (d: Descuento) => (d.tipo === 'pct' ? pctTexto(d.valor) : mxn0(d.valor))

/** Lo que se le pregunta a gerencia. */
const asunto = (mesa: number, d: Descuento, bruto: number) => ({ que: `Descuento de ${pctTexto(pctDescuento(d, bruto))} a ${laMesa(mesa)}`, cifra: -montoDescuento(d, bruto), motivo: d.motivo || undefined })
/** A la dueña no se le pide nada, pero el suyo queda autorizado: si luego baja la cuenta, se queda. */
const esDuena = () => personaActual()?.rol === 'duena'

/** Lo pone. `pide`: pasa del tope de su puesto. Devuelve quién lo autorizó («» si no hizo falta), o `null` si se cerró la hoja. */
async function aplicarlo(mesa: number, d: Descuento, bruto: number, pide: boolean): Promise<string | null> {
  const poner = (autorizo?: string) => ponerDescuento(mesa, { ...d, autorizo, rol: personaActual()?.rol }, quienFirma())
  if (pide) return siAutoriza(asunto(mesa, d, bruto), poner)
  // El tope lo sabe el servidor: si con el suyo sí pasa, entonces saca la hoja.
  if (MOTOR) return (await conGerencia(asunto(mesa, d, bruto), true, () => poner())) ? '' : null
  poner()
  return ''
}

/** «Deshacer»: regresa al descuento que había. Si lo había autorizado gerencia, o con la cuenta de ahora ya pasa del tope, se vuelve a pedir. */
export async function reponerDescuento(mesa: number, d: Descuento | null) {
  if (!d) return ponerDescuento(mesa, null, quienFirma())
  const bruto = brutoDe(sesion(), mesa)
  if (d.tipo === 'monto' && d.valor > bruto) return avisar({ titulo: 'El descuento no volvió', detalle: `Es más que la cuenta, que va en ${mxn(bruto)}.`, tono: 'alerta', icono: Discount01Icon })
  const rol = personaActual()?.rol
  const pide = !!d.autorizo || esDuena() || pasaDelTope(topeDe(ventaGuardada(), rol), pctDescuento(d, bruto), montoDescuento(d, bruto))
  await aplicarlo(mesa, d, bruto, pide)
}

export function HojaDescuento({ abierta, alCerrar, mesa }: { abierta: boolean; alCerrar: () => void; mesa: number }) {
  const s = useSesion()
  const persona = usePersona()
  const tope = topeDe(useVentaGuardada(), persona?.rol)
  const hasta = [pctTexto(tope.puntosBase / 100), ...(tope.centavos === null ? [] : [mxn0(tope.centavos / 100)])].join(' o ')
  const bruto = brutoDe(s, mesa)
  /** Lo que se cobra por ese consumo: con el IVA de esta cuenta, si va aparte. */
  const cuenta = (consumo: number) => mxn(conIva(centavos(consumo), ivaDe(s, mesa)))
  const actual = s.descuentos[mesa]
  const [tipo, setTipo] = useState<Descuento['tipo']>('pct')
  const [escrito, setEscrito] = useState('')
  const [motivo, setMotivo] = useState<string | null>(null)
  const motivos = useMotivos('descuento')
  const [otro, setOtro] = useState(false)
  // Cada vez que se abre: con el descuento que la cuenta ya trae, o en blanco.
  useEffect(() => {
    if (!abierta) return
    setTipo(actual?.tipo ?? 'pct')
    setEscrito(actual ? String(actual.valor) : '')
    setMotivo(actual?.motivo ?? null)
    setOtro(!!actual && !(RAPIDOS[actual.tipo] as readonly number[]).includes(actual.valor))
    // Sólo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierta])

  const valor = Number(escrito || 0)
  const propuesto: Descuento | undefined = valor > 0 ? { tipo, valor, motivo: motivo ?? '' } : undefined
  const monto = montoDescuento(propuesto, bruto)
  const pct = pctDescuento(propuesto, bruto)
  const pasado = tipo === 'pct' ? valor > 100 : valor > bruto
  const pideGerencia = pasaDelTope(tope, pct, monto)
  const lista = valor > 0 && !pasado && !!motivo

  const aplicar = async (boton: HTMLElement) => {
    if (!lista || !motivo) return
    const previo = actual ?? null
    const autorizo = await aplicarlo(mesa, { tipo, valor, motivo }, bruto, pideGerencia || esDuena())
    if (autorizo === null) return
    momento('descuento', { desde: boton })
    alCerrar()
    avisar({
      titulo: `Descuento de ${mxn(monto)} · ${mesaEnFrase(mesa)}`,
      detalle: [tipo === 'pct' ? pctTexto(valor) : null, motivo, autorizo && pideGerencia ? `autorizó ${autorizo}` : null].filter(Boolean).join(' · '),
      icono: Discount01Icon,
      accion: { texto: 'Deshacer', alHacer: () => void reponerDescuento(mesa, previo) },
    })
  }
  const quitar = async () => {
    if (!actual) return
    const puesto = ponerDescuento(mesa, null, quienFirma())
    if (MOTOR) await puesto
    momento('deshacer')
    alCerrar()
    avisar({ titulo: `Descuento quitado · ${mesaEnFrase(mesa)}`, detalle: `La cuenta vuelve a ${cuenta(bruto)}`, icono: Discount01Icon, accion: { texto: 'Deshacer', alHacer: () => void reponerDescuento(mesa, actual) } })
  }

  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Descuento a la cuenta"
      nota={`${nombreDeMesa(mesa)} · consumo ${mxn(bruto)}`}
      pie={
        <>
          <p className={cx('a-etiqueta mr-auto min-w-0 text-pretty', pasado && 'text-alerta')} role={pasado ? 'status' : undefined}>
            {pasado
              ? tipo === 'pct'
                ? 'Hasta 100\u00a0%'
                : 'Más que el consumo'
              : !valor
                ? persona?.rol === 'duena'
                  ? 'Queda anotado con tu nombre.'
                  : !tope.puntosBase
                    ? 'Cualquier descuento lo autoriza gerencia.'
                    : `Hasta ${hasta} lo aplicas tú.`
                : !motivo
                  ? 'Elige el motivo: queda en el reporte.'
                  : pideGerencia
                    ? persona?.rol === 'duena'
                      ? 'Pasa del tope: queda con tu nombre.'
                      : `Pasa de ${hasta}: lo autoriza gerencia.`
                    : 'Queda anotado con tu nombre.'}
          </p>
          {actual && (
            <Boton tono="fantasma" onClick={quitar}>
              Quitar
            </Boton>
          )}
          <Boton disabled={!lista} onClick={(e) => aplicar(e.currentTarget)}>
            Aplicar
          </Boton>
        </>
      }
    >
      <div className="grid gap-5">
        <Segmentado
          etiqueta="Tipo de descuento"
          opciones={TIPOS}
          valor={tipo}
          alCambiar={(t) => {
            setTipo(t)
            setEscrito('')
            setOtro(false)
          }}
          talla="md"
        />
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <Tecleada texto={vistoDe(escrito || '0')} apagada={!valor} prefijo={tipo === 'monto' ? '−$' : '−'} sufijo={tipo === 'pct' ? '%' : undefined} />
          <p className="pb-2 text-right text-[0.9375rem] text-suave" role="status">
            {valor > 0 && !pasado ? (
              <>
                {tipo === 'pct' ? <span className="font-medium text-tinta tabular-nums">−{mxn(monto)}</span> : <span className="font-medium text-tinta tabular-nums">{pctTexto(Math.round(pct * 10) / 10)}</span>}
                <br />
                queda en <span className="font-medium text-tinta tabular-nums">{cuenta(bruto - monto)}</span>
              </>
            ) : (
              'Elige cuánto'
            )}
          </p>
        </div>
        <div role="group" aria-label={tipo === 'pct' ? 'Porcentajes de siempre' : 'Montos de siempre'} className="flex flex-wrap gap-2" data-abierto={otro ? '' : undefined}>
          {RAPIDOS[tipo].map((v) => {
            const puesto = !otro && valor === v
            return (
              <button
                key={v}
                type="button"
                aria-pressed={puesto}
                className={cx('a-pestana', !puesto && 'a-hundido')}
                onClick={() => {
                  setOtro(false)
                  setEscrito(String(v))
                }}
              >
                {tipo === 'pct' ? pctTexto(v) : mxn0(v)}
              </button>
            )
          })}
          <button
            type="button"
            aria-pressed={otro}
            aria-expanded={otro}
            className={cx('a-pestana', !otro && 'a-hundido')}
            onClick={() => {
              setOtro(!otro)
              if (!otro) setEscrito('')
            }}
          >
            Otro
          </button>
          {/* «Otro» abre el teclado aquí mismo: los de siempre no lo necesitan. */}
          <div className="a-dobla w-full" inert={!otro}>
            <div>
              <Teclado className="a-teclado-chico pt-2" etiqueta={tipo === 'pct' ? 'Porcentaje de descuento' : 'Monto de descuento'} alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
            </div>
          </div>
        </div>
        <Motivos opciones={motivos} valor={motivo} alElegir={setMotivo} />
      </div>
    </Hoja>
  )
}
