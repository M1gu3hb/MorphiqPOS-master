import { CashierIcon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { alCerrar, CONEXION, cuando, enLinea, esTarjeta, LARGO_NOMBRE, malNombre, porQueSeQueda, type Aparato, type DeMuestra } from '~/data/aparatos'
import { momento } from '~/momentos'
import { useCajasDelNegocio } from '~/site/cajas'
import { cierraSesion, diceAlQuitar, laEligeSuApp, ponCaja, ponImpresora, ponNombre } from '~/site/datos/aparatos'
import { Cambia } from './aparatos-cambia'
import { Boton } from '~/ui/controles'
import { Estado } from '~/ui/estado'
import { useEstirar } from '~/ui/estirar'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableCerrar, DesplegableNota, DesplegableTitulo, Menu, MenuBoton, MenuGrupoRadio, MenuLista, MenuRadio } from '~/ui/menus'

import { Grupo } from './portal-renglones'

// LO DE CADA APARATO (P13): su nombre, si está en línea, su caja, su impresora, quién lo trae y cómo quitarlo.

type FichaProps = {
  a: DeMuestra
  lista: readonly DeMuestra[]
  guardado: (que: string) => ReactNode
  cambia: (que: string, haz: () => boolean | Promise<boolean>) => void
  alConectar: () => void
  alQuitar: () => void
}

export function Ficha({ a, lista, guardado, cambia, alConectar, alQuitar }: FichaProps) {
  const { cajas } = useCajasDelNegocio()
  const suCaja = cajas.find((c) => c.id === a.cajaId)?.nombre ?? null
  const seQueda = porQueSeQueda(a, suCaja)
  const caja = useRef<HTMLDivElement>(null)
  const estira = useEstirar(caja, `${a.id}-${a.cajaAbierta}-${!!a.persona}-${a.porCerrar}-${seQueda}-${!!a.impresora}`)
  const tarjeta = esTarjeta(a)
  return (
    <div ref={caja} className="at-ficha" {...estira}>
      <div data-e="nombre">
        <Cambia clave={a.id}>
          <Nombre a={a} otros={lista.filter((x) => x.id !== a.id).map((x) => x.nombre)} guardado={guardado('nombre')} alPoner={(n) => cambia('nombre', () => ponNombre(a.id, n))} />
          <p className="at-estado">
            <Estado tono={enLinea(a) ? 'bien' : 'alerta'}>{enLinea(a) ? 'En línea' : `Sin conexión, ${cuando(a)}`}</Estado>
          </p>
        </Cambia>
      </div>
      {!tarjeta && (
        <div data-e="caja" className="at-raya">
          <Cambia clave={a.id}>
            <Grupo titulo="Caja" nota={a.cajaAbierta ? 'Abierta. Se cambia después del corte.' : undefined} guardado={guardado('caja')} className="at-renglon">
              <Menu>
                <MenuBoton icono={CashierIcon} flecha disabled={a.cajaAbierta} aria-label={`Caja: ${suCaja ?? 'ninguna'}`}>
                  {suCaja ?? 'Ninguna'}
                </MenuBoton>
                <MenuLista align="end">
                  <MenuGrupoRadio
                    value={a.cajaId ?? ''}
                    onValueChange={(v) => {
                      momento('opcion')
                      cambia('caja', () => ponCaja(a.id, v || null))
                    }}
                  >
                    {cajas.map((c) => (
                      <MenuRadio key={c.id} value={c.id} closeOnSelect>
                        {c.nombre}
                      </MenuRadio>
                    ))}
                    <MenuRadio value="" closeOnSelect>Ninguna</MenuRadio>
                  </MenuGrupoRadio>
                </MenuLista>
              </Menu>
            </Grupo>
          </Cambia>
        </div>
      )}
      {!tarjeta && (
        <div data-e="impresora" className="at-raya">
          <Cambia clave={`${a.id}-${a.impresora?.nombre}`}>
            <Dato titulo={a.impresora?.nombre ?? 'Sin impresora'} nota={a.impresora ? `${a.impresora.anchoMm} mm, ${CONEXION[a.impresora.por]}` : undefined}>
              {guardado('impresora')}
              {!laEligeSuApp(a) &&
                (a.impresora ? (
                  <Boton tono="secundario" talla="chico" data-sonido="ninguno" onClick={() => (momento('quitar'), cambia('impresora', () => ponImpresora(a.id, null)))}>
                    Quitar
                  </Boton>
                ) : (
                  <Boton tono="secundario" talla="chico" onClick={alConectar}>
                    Conectar
                  </Boton>
                ))}
            </Dato>
          </Cambia>
        </div>
      )}
      <div data-e="sesion" className="at-raya">
        <Cambia clave={`${a.id}-${a.persona?.id}-${a.porCerrar}`}>
          <Dato titulo={tarjeta ? 'Terminal de tarjetas' : a.persona ? a.persona.nombre : 'Sin sesión'} nota={a.porCerrar ? 'Se cierra en cuanto se conecte' : a.sistema}>
            {!a.esEste && a.persona && !a.porCerrar && <Cerrar a={a} caja={suCaja} alCerrar={() => (momento('quitar'), cambia('cierra', () => cierraSesion(a.id)))} />}
            {guardado('cierra')}
          </Dato>
        </Cambia>
      </div>
      {!a.esEste && (
        <div data-e="quitar" className="at-raya">
          <Cambia clave={`${a.id}-${seQueda}`}>
            <Dato titulo="¿Se perdió?" nota={seQueda ?? diceAlQuitar(a)}>
              {!seQueda && (
                <Boton tono="secundario" talla="chico" onClick={alQuitar}>
                  {tarjeta ? 'Quitar terminal' : 'Quitar aparato'}
                </Boton>
              )}
            </Dato>
          </Cambia>
        </div>
      )}
    </div>
  )
}

/** Un renglón: qué es, con su nota debajo; a la derecha, lo que se puede hacer. */
const Dato = ({ titulo, nota, children }: { titulo: string; nota?: string; children?: ReactNode }) => (
  <div className="at-dato">
    <p>
      <b>{titulo}</b>
      {nota && <small>{nota}</small>}
    </p>
    {children}
  </div>
)

export function Nombre({ a, otros, guardado, alPoner }: { a: Aparato; otros: readonly string[]; guardado?: ReactNode; alPoner: (n: string) => void }) {
  const [texto, setTexto] = useState(a.nombre)
  const id = useId()
  const mal = texto === a.nombre ? null : malNombre(texto, otros)
  useEffect(() => setTexto(a.nombre), [a.nombre])
  const listo = () => {
    if (mal) return setTexto(a.nombre)
    if (texto.trim() !== a.nombre) alPoner(texto)
  }
  return (
    <div className="at-nombre">
      <input
        value={texto}
        maxLength={LARGO_NOMBRE}
        aria-label="Nombre del aparato"
        aria-invalid={mal ? true : undefined}
        aria-describedby={mal ? id : undefined}
        autoComplete="off"
        onChange={(e) => setTexto(e.target.value)}
        onBlur={listo}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key !== 'Escape') return
          setTexto(a.nombre)
          e.stopPropagation()
        }}
      />
      {mal ? (
        <span id={id} role="alert">
          {mal}
        </span>
      ) : (
        guardado
      )}
    </div>
  )
}

function Cerrar({ a, caja, alCerrar: cierra }: { a: DeMuestra; caja: string | null; alCerrar: () => void }) {
  const dice = alCerrar(a, caja)
  return (
    <Desplegable>
      <DesplegableBoton talla="chico">Cerrar sesión</DesplegableBoton>
      <DesplegableCaja sobre="edge" align="end" className="at-caja-cierra">
        <DesplegableTitulo>
          ¿Cerrar la sesión de {a.persona!.nombre} en {a.nombre}?
        </DesplegableTitulo>
        {dice.map((d) => (
          <DesplegableNota key={d}>{d}</DesplegableNota>
        ))}
        <DesplegableCerrar className="a-boton at-confirma" data-tono="primario" onClick={cierra}>
          <span className="a-boton-contenido">Cerrarla</span>
        </DesplegableCerrar>
      </DesplegableCaja>
    </Desplegable>
  )
}
