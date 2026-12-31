import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useState, type ReactNode } from 'react'

import { momento } from '~/momentos'
import { conCobro, DIAS, SEMANA } from '~/reservar/config-dice'
import { MONTO_DE_FABRICA } from '~/reservar/datos/ajustes'
import { TOPES } from '~/reservar/datos/topes'
import type { Monto, Trato } from '~/reservar/datos/tipos'
import { seCobra, SIN_COBRO } from '~/site/reservas-en-linea'
import { Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '~/ui/menus'

// UN AJUSTE SE LEE COMO UNA FRASE, y tocarla la abre ahí mismo: el renglón se vuelve la tarjeta donde se cambia.

export function Frase({ que, dice, guardado, titulo, alAbrir, children }: { que: string; dice: string; guardado?: ReactNode; titulo?: string; alAbrir?: () => void; children: ReactNode }) {
  return (
    <div className="rl-frase">
      <Desplegable onOpenChange={(si) => si && alAbrir?.()}>
        <DesplegableBoton className="rl-frase-boton" aria-label={`${que}: ${dice}`}>
          <b>{que}</b>
          <span>{dice}</span>
          <Ico icon={ArrowRight01Icon} size={17} />
        </DesplegableBoton>
        <DesplegableCaja className="rl-caja" side="top" sobre="edge" align="end">
          <DesplegableTitulo>{titulo ?? que}</DesplegableTitulo>
          {children}
        </DesplegableCaja>
      </Desplegable>
      {guardado}
    </div>
  )
}

/** Un renglón de adentro: su nombre y, a la derecha o abajo, con qué se cambia. */
export const Renglon = ({ nombre, abajo, children }: { nombre: string; abajo?: boolean; children: ReactNode }) => (
  <div className="rl-renglon" data-abajo={abajo ? '' : undefined}>
    <span>{nombre}</span>
    {children}
  </div>
)

/** Pesos enteros. Se guarda al escribir; vacío o en ceros, se queda el de antes. */
function Pesos({ valor, alCambiar, etiqueta }: { valor: number; alCambiar: (centavos: number) => void; etiqueta: string }) {
  const id = useId()
  const [t, ponT] = useState(String(valor / 100))
  useEffect(() => ponT(String(valor / 100)), [valor])
  return (
    <label className="rl-pesos a-hundido" htmlFor={id}>
      <span aria-hidden>$</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        aria-label={etiqueta}
        value={t}
        onChange={(e) => {
          const n = e.target.value.replace(/\D/g, '').slice(0, 5)
          ponT(n)
          if (Number(n) > 0) alCambiar(Math.min(TOPES.montoMaximo, Number(n) * 100))
        }}
        onBlur={() => ponT(String(valor / 100))}
      />
    </label>
  )
}
export const DelMonto = ({ m, alPoner }: { m: Monto; alPoner: (m: Monto) => void }) => (
  <div className="rl-monto">
    <Pesos valor={m.centavos} etiqueta="Cuánto" alCambiar={(centavos) => alPoner({ ...m, centavos })} />
    <Segmentado
      etiqueta="Por qué"
      talla="md"
      opciones={[
        { value: 'persona', label: 'Por persona' },
        { value: 'reserva', label: 'Por reserva' },
      ]}
      valor={m.por}
      alCambiar={(por) => alPoner({ ...m, por })}
    />
  </div>
)

/** Qué se le pide: si la contesta el restaurante, y qué deja. */
export function DelTrato({ t, alPoner }: { t: Trato; alPoner: (t: Trato) => void }) {
  return (
    <>
      <Segmentado
        etiqueta="Quién la confirma"
        talla="md"
        className="rl-ancho"
        opciones={[
          { value: 'sola', label: 'Queda sola' },
          { value: 'yo', label: 'Tú la contestas' },
        ]}
        valor={t.revisa ? 'yo' : 'sola'}
        alCambiar={(v) => (momento('opcion'), alPoner({ ...t, revisa: v === 'yo' }))}
      />
      {seCobra() || t.cobro !== 'nada' ? (
        <Segmentado
          etiqueta="Qué deja"
          talla="md"
          className="rl-ancho"
          opciones={[
            { value: 'nada', label: 'Nada' },
            { value: 'anticipo', label: 'Anticipo' },
            { value: 'garantia', label: 'Su tarjeta' },
          ]}
          valor={t.cobro}
          alCambiar={(v) => (momento('opcion'), alPoner(conCobro(t, v)))}
        />
      ) : null}
      {!seCobra() && <p>Anticipo o su tarjeta: {SIN_COBRO.charAt(0).toLowerCase() + SIN_COBRO.slice(1)}</p>}
      {t.cobro !== 'nada' && <DelMonto m={t.monto ?? MONTO_DE_FABRICA} alPoner={(monto) => alPoner({ ...t, monto })} />}
      {t.cobro === 'garantia' && <p>No se cobra nada: sólo si no llega.</p>}
    </>
  )
}

/** Siete letras, una por día. Siempre queda al menos uno. */
export function LosDias({ dias, alPoner }: { dias: readonly number[]; alPoner: (d: readonly number[]) => void }) {
  return (
    <div className="rl-siete" role="group" aria-label="Días">
      {SEMANA.map((d) => {
        const si = dias.includes(d)
        return (
          <button key={d} type="button" aria-pressed={si} aria-label={DIAS[d]} onClick={() => (si && dias.length === 1 ? momento('error') : (momento('opcion'), alPoner(si ? dias.filter((x) => x !== d) : [...dias, d])))}>
            {DIAS[d].charAt(0).toUpperCase()}
          </button>
        )
      })}
    </div>
  )
}
