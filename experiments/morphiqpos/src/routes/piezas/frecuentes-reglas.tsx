import { Add01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useState, type ReactNode } from 'react'

import { enDinero } from '~/data/restaurante'
import type { Armar } from '~/fidelidad/armar'
import { conCaduca, conCuantas, conJunta, conPremio, CUANTO_GUARDA, MESES, premiosDe, sinPremio, TOPE } from '~/fidelidad/datos/programa'
import type { Centavos, Junta, Premio, Programa } from '~/fidelidad/datos/tipos'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { CAMPO, Contador } from '~/ui/entradas'
import { Desplegable, DesplegableBoton, DesplegableCaja, Selector } from '~/ui/menus'

import { Grupo, Prende } from './portal-renglones'

// LAS REGLAS: qué se junta, con cuánto, qué se gana y qué cuenta. Lo que resulta se lee en pesos junto a la tarjeta (fidelidad/ejemplo.ts).
// Cambiarlas nunca borra lo que alguien ya juntó.

const JUNTAS: readonly { value: Junta; label: string }[] = [
  { value: 'visitas', label: 'Por visitas' },
  { value: 'puntos', label: 'Por puntos' },
]
type Pone = (que: string, nuevo: Programa) => void

/** Un número que se escribe: se acepta mientras tenga sentido y al salir se queda en lo que vale. */
function Numero({ valor, alPoner, min = 0, max, antes, despues, etiqueta }: { valor: number; alPoner: (v: number) => void; min?: number; max: number; antes?: string; despues?: string; etiqueta: string }) {
  const [escrito, setEscrito] = useState<string | null>(null)
  return (
    <span className="fe-numero">
      {antes && <span aria-hidden>{antes}</span>}
      <input
        className={CAMPO}
        inputMode="decimal"
        aria-label={etiqueta}
        value={escrito ?? String(valor)}
        onFocus={(ev) => ev.target.select()}
        onChange={(ev) => {
          const t = ev.target.value.replace(/[^\d.]/g, '').slice(0, 7)
          setEscrito(t)
          const n = Number(t)
          if (t && Number.isFinite(n) && n >= min && n <= max) alPoner(n)
        }}
        onBlur={() => setEscrito(null)}
      />
      {despues && <span>{despues}</span>}
    </span>
  )
}
const Pesos = ({ valor, alPoner, min = 0, max, etiqueta, despues }: { valor: Centavos; alPoner: (v: Centavos) => void; min?: Centavos; max: Centavos; etiqueta: string; despues?: string }) => (
  <Numero antes="$" despues={despues} etiqueta={etiqueta} valor={valor / 100} min={min / 100} max={max / 100} alPoner={(v) => alPoner(Math.round(v * 100))} />
)

type Props = { p: Programa; secciones: Armar['secciones']; guardado: (que: string) => ReactNode; alPoner: Pone }
export function PanelReglas({ p, secciones, guardado, alPoner }: Props) {
  const porVisitas = p.como === 'visitas'
  const premios = premiosDe(p)
  return (
    <>
      <Segmentado etiqueta="Qué se junta" talla="md" opciones={JUNTAS} valor={p.como} alCambiar={(como) => (momento('opcion'), alPoner('como', conJunta(p, como)))} />
      <div key={p.como} className="fe-junta">
        {porVisitas ? (
          <>
            <Renglon titulo="Visitas para llenarla" guardado={guardado('cuantas')}>
              <Contador etiqueta="Visitas para llenarla" valor={p.visitas.cuantas} min={TOPE.visitas.de} max={TOPE.visitas.a} alCambiar={(n) => alPoner('cuantas', conCuantas(p, n))} />
            </Renglon>
            <Renglon titulo="Consumo mínimo" guardado={guardado('minimo')}>
              <Pesos etiqueta="Consumo mínimo para que cuente la visita" valor={p.visitas.minimo} max={TOPE.minimo} alPoner={(minimo) => alPoner('minimo', { ...p, visitas: { ...p.visitas, minimo } })} />
            </Renglon>
          </>
        ) : (
          <Renglon titulo="Por cada" guardado={guardado('porCada')}>
            <span className="fe-cambio">
              <Pesos etiqueta="Por cada cuántos pesos" valor={p.puntos.porCada} min={1_000} max={100_000} alPoner={(porCada) => alPoner('porCada', { ...p, puntos: { ...p.puntos, porCada } })} />
              <span>da</span>
              <Numero etiqueta="Cuántos puntos da" valor={p.puntos.da} min={1} max={1_000} alPoner={(da) => alPoner('porCada', { ...p, puntos: { ...p.puntos, da: Math.round(da) } })} />
            </span>
          </Renglon>
        )}
      </div>
      <Grupo titulo="Premios" guardado={guardado('premios')}>
        <ul key={p.como} className="fe-premios">
          {premios.map((x, i) => (
            <li key={x.id}>
              <UnPremio p={p} x={x} fijo={(porVisitas && i === premios.length - 1) || premios.length < 2} deEn={porVisitas && i === premios.length - 1} alPoner={(nuevo) => alPoner('premios', nuevo)} />
            </li>
          ))}
          {premios.length < TOPE.premios && (
            <li>
              <button
                type="button"
                className="fe-otro-premio"
                onClick={() => {
                  momento('agregar')
                  const en = porVisitas ? Math.max(1, Math.floor(p.visitas.cuantas / 2)) : (premios.at(-1)?.en ?? 0) + 100
                  alPoner('premios', conPremio(p, { id: `p${Date.now().toString(36)}`, nombre: 'Otro premio', en, costo: 0 }))
                }}
              >
                <Ico icon={Add01Icon} size={18} />
                Otro premio
              </button>
            </li>
          )}
        </ul>
      </Grupo>
      <QueCuenta p={p} secciones={secciones} guardado={guardado('cuenta')} alPoner={(nuevo) => alPoner('cuenta', nuevo)} />
      <Prende titulo="Ofrecerla al cobrar" nota="Ya cobrado, sale junto al ticket." activo={p.enCobrar} guardado={guardado('enCobrar')} alCambiar={(enCobrar) => (momento(enCobrar ? 'encender' : 'apagar'), alPoner('enCobrar', { ...p, enCobrar }))} />
      <div className="pq-mas">
        <Mas p={p} alPoner={(nuevo) => alPoner('mas', nuevo)} />
        {guardado('mas') || guardado('como')}
      </div>
    </>
  )
}

const Renglon = ({ titulo, guardado, children }: { titulo: string; guardado: ReactNode; children: ReactNode }) => (
  <div className="fe-ajuste">
    <span>
      <b>{titulo}</b>
      {guardado}
    </span>
    {children}
  </div>
)

function UnPremio({ p, x, fijo, deEn, alPoner }: { p: Programa; x: Premio; /** No se puede quitar. */ fijo: boolean; /** El que llena la tarjeta: va en la última. */ deEn: boolean; alPoner: (p: Programa) => void }) {
  const [nombre, setNombre] = useState(x.nombre)
  useEffect(() => setNombre(x.nombre), [x.nombre])
  const id = useId()
  const donde = p.como === 'visitas' ? `visita ${x.en}` : `${x.en} puntos`
  const pon = (c: Partial<Premio>) => alPoner(conPremio(p, { ...x, ...c }))
  return (
    <Desplegable>
      <DesplegableBoton className="fe-premio" aria-label={`${x.nombre}, ${donde}. Cambiarlo`}>
        <span>{x.nombre}</span>
        <small>
          {donde}
          <em data-falta={x.costo === 0 || undefined}>{x.costo ? `te cuesta ${enDinero(x.costo / 100)}` : 'sin costo escrito'}</em>
        </small>
      </DesplegableBoton>
      <DesplegableCaja className="fe-caja-premio" side="top" sobre="edge">
        <label className="fe-campo" htmlFor={`${id}-n`}>
          <b>Qué regalas</b>
          <input
            id={`${id}-n`}
            className={CAMPO}
            value={nombre}
            maxLength={TOPE.nombre}
            autoComplete="off"
            onChange={(ev) => {
              setNombre(ev.target.value)
              if (ev.target.value.trim()) pon({ nombre: ev.target.value })
            }}
            onBlur={() => setNombre((v) => v.trim() || x.nombre)}
          />
        </label>
        {deEn ? (
          <p className="fe-nota">Se gana al llenar la tarjeta.</p>
        ) : p.como === 'visitas' ? (
          <Renglon titulo="En la visita" guardado={null}>
            <Contador etiqueta="En qué visita" valor={x.en} min={1} max={p.visitas.cuantas - 1} alCambiar={(en) => pon({ en })} />
          </Renglon>
        ) : (
          <Renglon titulo="Cuesta" guardado={null}>
            <Numero etiqueta="Cuántos puntos cuesta" despues="puntos" valor={x.en} min={1} max={TOPE.puntos} alPoner={(en) => pon({ en: Math.round(en) })} />
          </Renglon>
        )}
        <Renglon titulo="Lo que te cuesta a ti" guardado={null}>
          <Pesos etiqueta="Lo que te cuesta a ti" valor={x.costo} max={TOPE.costo} alPoner={(costo) => pon({ costo })} />
        </Renglon>
        {!fijo && (
          <Boton tono="fantasma" talla="chico" onClick={() => (momento('quitar'), alPoner(sinPremio(p, x.id)))}>
            Quitar este premio
          </Boton>
        )}
      </DesplegableCaja>
    </Desplegable>
  )
}

/** Se toca y queda tachado: eso no cuenta. La propina nunca cuenta. */
function QueCuenta({ p, secciones, guardado, alPoner }: { p: Programa; secciones: Props['secciones']; guardado: ReactNode; alPoner: (p: Programa) => void }) {
  const cosa = (nombre: string, cuenta: boolean, nuevo: () => Programa, clave: string) => (
    <button key={clave} type="button" aria-pressed={cuenta} onClick={() => (momento('opcion'), alPoner(nuevo()))}>
      {nombre}
    </button>
  )
  return (
    <Grupo titulo="Qué cuenta" nota="Toca lo que no. La propina nunca cuenta." guardado={guardado}>
      <div className="pq-ve">
        {secciones.map((c) => {
          const cuenta = !p.fuera.includes(c.id)
          return cosa(c.nombre, cuenta, () => ({ ...p, fuera: cuenta ? [...p.fuera, c.id] : p.fuera.filter((x) => x !== c.id) }), c.id)
        })}
        {cosa('Para llevar', p.paraLlevar, () => ({ ...p, paraLlevar: !p.paraLlevar }), 'llevar')}
        {cosa('Cuentas con descuento', p.conDescuento, () => ({ ...p, conDescuento: !p.conDescuento }), 'descuento')}
      </div>
    </Grupo>
  )
}

const CANJEA = { piso: 'Quien atiende', caja: 'Sólo la caja', gerencia: 'Con PIN de gerencia' } as const
function Mas({ p, alPoner }: { p: Programa; alPoner: (p: Programa) => void }) {
  const elige = (nuevo: Programa) => (momento('opcion'), alPoner(nuevo))
  return (
    <Desplegable>
      <DesplegableBoton flecha className="pq-resto">
        {MOTOR ? 'Vencimiento y tope por día' : 'Vencimiento y permisos'}
      </DesplegableBoton>
      <DesplegableCaja className="pq-caja-resto fe-caja-mas" side="top" sobre="edge">
        <Renglon titulo="Se vence" guardado={null}>
          <Selector
            etiqueta="Cuándo se vence lo juntado"
            opciones={[...MESES.map((m) => ({ value: String(m), label: `A los ${m} meses sin venir` })), { value: 'nunca', label: 'Nunca' }]}
            valor={p.caduca === null ? 'nunca' : String(p.caduca)}
            alCambiar={(v) => elige(conCaduca(p, v === 'nunca' ? null : Number(v), Date.now()))}
          />
        </Renglon>
        {/* Con el motor, los premios se entregan con el PIN de gerencia, y el nombre y el teléfono son los de su ficha en Clientes. */}
        {!MOTOR && (
          <Renglon titulo="Entrega premios" guardado={null}>
            <Selector etiqueta="Quién entrega los premios" opciones={(Object.keys(CANJEA) as (keyof typeof CANJEA)[]).map((value) => ({ value, label: CANJEA[value] }))} valor={p.canjea} alCambiar={(canjea) => elige({ ...p, canjea })} />
          </Renglon>
        )}
        <Renglon titulo="Cuentas por día" guardado={null}>
          <Contador etiqueta="Cuántas cuentas suma una tarjeta por día" valor={p.topes.porDia} min={1} max={5} alCambiar={(porDia) => alPoner({ ...p, topes: { porDia } })} />
        </Renglon>
        {!MOTOR && (
          <Renglon titulo="Guardar sus datos" guardado={null}>
            <Selector etiqueta="Cuánto se guardan el nombre y el teléfono" opciones={CUANTO_GUARDA.map((d) => ({ value: String(d), label: d < 365 ? '6 meses sin venir' : d === 365 ? '1 año sin venir' : '2 años sin venir' }))} valor={String(p.guardaDias)} alCambiar={(v) => elige({ ...p, guardaDias: Number(v) })} />
          </Renglon>
        )}
      </DesplegableCaja>
    </Desplegable>
  )
}
