import { Tick02Icon } from '@hugeicons/core-free-icons'
import { useState, type ReactNode } from 'react'

import { mxn } from '~/data/restaurante'

import { cx, vars } from './base'
import { Boton, Segmentado } from './controles'
import { Teclado, teclear } from './entradas'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableNota, DesplegableTitulo } from './menus'

// Una cifra propia junto a las de siempre: el botón «Otra» (u «Otro») se vuelve, como menú líquido, una tarjeta con
// el modo (porcentaje o monto, si hay dos), la cifra que se teclea, lo que equivale y «Usar». Ya elegida, el
// botón lleva la cifra y queda marcado. La usan la propina de Cobrar y el fondo de caja del Corte (ronda 4).

export type ModoCifra = {
  id: string
  /** El nombre en el segmentado de modos: «Porcentaje», «Monto». */
  nombre: string
  unidad: 'pesos' | 'porcentaje'
  /** Lo más que se acepta y cómo se dice si se pasa: «Hasta 100 %». */
  tope: number
  pasado: string
  /** Lo que equivale lo tecleado: «$120.50», «1.8 %». */
  equivale?: (valor: number) => string
  /** El nombre del teclado para el lector de pantalla. */
  teclado: string
}

export function OtraCifra({
  titulo,
  nota,
  modos,
  actual,
  propia,
  etiqueta,
  nombre,
  accion,
  alUsar,
  pie,
  ancho = '19rem',
  className,
}: {
  titulo: string
  nota?: ReactNode
  modos: readonly ModoCifra[]
  /** Lo elegido ahora: si es una cifra propia, el menú abre con ella en su modo. */
  actual: { modo: string; valor: number }
  propia: boolean
  /** El texto del botón: «Otra», o la cifra propia ya elegida. */
  etiqueta: string
  /** El nombre accesible del botón. */
  nombre: string
  /** El botón que confirma: «Usar esta propina». */
  accion: string
  alUsar: (modo: string, valor: number) => void
  /** Debajo de «Usar»: a dónde ir a cambiar las de siempre. */
  pie?: ReactNode
  ancho?: string
  className?: string
}) {
  const [abierta, setAbierta] = useState(false)
  const [modo, setModo] = useState(actual.modo)
  const [escrito, setEscrito] = useState('')
  const abrir = (a: boolean) => {
    // Cada vez empieza con lo que hay: la cifra propia en su modo, o en blanco.
    if (a) {
      setModo(propia ? actual.modo : modos.some((m) => m.id === actual.modo) ? actual.modo : modos[0].id)
      setEscrito(propia ? String(actual.valor) : '')
    }
    setAbierta(a)
  }
  const m = modos.find((x) => x.id === modo) ?? modos[0]
  const valor = Number(escrito || 0)
  const pasa = valor > m.tope
  const valida = escrito !== '' && !pasa
  return (
    <Desplegable open={abierta} onOpenChange={abrir}>
      <DesplegableBoton talla="chico" flecha className={cx('a-otra-cifra', className)} data-propia={propia ? '' : undefined} aria-label={nombre}>
        {etiqueta}
      </DesplegableBoton>
      <DesplegableCaja sobre="edge" align="end" className="a-otra-caja" style={vars({ '--a-ancho': ancho })}>
        <div className="flex items-baseline justify-between gap-3 px-1">
          <DesplegableTitulo>{titulo}</DesplegableTitulo>
          {nota && <DesplegableNota>{nota}</DesplegableNota>}
        </div>
        {modos.length > 1 && (
          <Segmentado
            etiqueta={`${titulo} en`}
            opciones={modos.map((x) => ({ value: x.id, label: x.nombre }))}
            valor={modo}
            alCambiar={(v) => {
              setModo(v)
              setEscrito('')
            }}
            className="self-start"
          />
        )}
        <div className="flex items-end justify-between gap-3 px-1" aria-live="polite">
          <p className="a-cifra flex items-baseline text-[2.25rem]" role="img" aria-label={escrito ? (m.unidad === 'porcentaje' ? `${valor} por ciento` : mxn(valor)) : 'Sin escribir'}>
            {m.unidad === 'pesos' && (
              <span aria-hidden className="mr-[0.08em] self-start pt-[0.3em] text-[0.42em] font-normal text-suave">
                $
              </span>
            )}
            <span aria-hidden className={escrito ? undefined : 'text-tenue'}>
              {escrito ? Number(escrito.split('.')[0] || 0).toLocaleString('es-MX') + (escrito.includes('.') ? `.${escrito.split('.')[1]}` : '') : '0'}
            </span>
            {m.unidad === 'porcentaje' && (
              <span aria-hidden className="ml-[0.08em] text-[0.42em] font-normal text-suave">
                %
              </span>
            )}
          </p>
          <p className={cx('pb-1.5 text-right text-[0.875rem] tabular-nums', pasa ? 'text-alerta' : 'text-suave')}>{pasa ? m.pasado : escrito && m.equivale ? `= ${m.equivale(valor)}` : ''}</p>
        </div>
        <Teclado etiqueta={m.teclado} alPulsar={(t) => setEscrito((e) => teclear(e, t))} className="a-teclado-chico" />
        <Boton
          icono={Tick02Icon}
          disabled={!valida}
          onClick={() => {
            alUsar(m.id, valor)
            setAbierta(false)
          }}
        >
          {accion}
        </Boton>
        {pie}
      </DesplegableCaja>
    </Desplegable>
  )
}
