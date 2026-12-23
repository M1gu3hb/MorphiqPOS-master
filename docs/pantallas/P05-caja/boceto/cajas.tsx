import { Add01Icon, ArrowLeft01Icon, ArrowRight01Icon, Delete02Icon, DragDropVerticalIcon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'

import { inicialesDe, montosDe } from '~/data/cajas'
import { mxn0 } from '~/data/restaurante'
import type { Cajon, Escena } from '~/maqueta/cajones-pintado'
import { momento } from '~/momentos'
import { CASO, type Nota, type Parte } from '~/p05/casos'
import { anadir, cambiar, choca, LOS_COLORES, montoDe, mover, quitar, TOPE, type Caja, type Config, type Reglas } from '~/p05/estado'
import { Enlace } from '~/site/router'
import { cx, Ico, vars } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { Deslizador, Interruptor, Teclado, teclear } from '~/ui/entradas'
import { Selector } from '~/ui/menus'
import { Mostrador } from '~/ui/mostrador'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { Tecleada, vistoDe } from '~/ui/tecleada'

// P05 · CAJAS. La misma forma que «Abrir caja»: una sola respuesta enorme y, junto, el mostrador que la enseña. De entrada,
// sólo con cuánto abren y cuáles son; lo de retiros y corte se toca una vez y vive en su vista. Se guarda solo; lo que se
// deshace o no se puede se dice junto a lo que se tocó.

const DEMAS: readonly { value: Parte; label: string }[] = [
  { value: 'retiros', label: 'Retiros' },
  { value: 'corte', label: 'Corte' },
]
const RETIROS = [0, 500, 1000] as const
const pesos = (n: number) => `$${n.toLocaleString('es-MX')}`
const CIFRA_LARGA = 100_000

const cajonDe = (c: Caja): Cajon => ({ id: c.id, nombre: c.nombre, color: c.color, ...(c.turno && { llave: inicialesDe(c.turno.quien) }) })
const Cajita = ({ color }: { color: string }) => <i aria-hidden className="ac-cajita" style={{ '--caja': color } as CSSProperties} />

export default function Cajas() {
  const [config, setConfig] = useState<Config>(CASO.config)
  const [antes, setAntes] = useState<Config | null>(CASO.antes ?? null)
  const [parte, setParte] = useState<Parte>(CASO.parte)
  const [elegida, setElegida] = useState<string | null>(CASO.elegida ?? null)
  const [texto, setTexto] = useState<string | null>(CASO.escribe ?? null)
  const [teclado, setTeclado] = useState(CASO.teclado ?? false)
  const [empieza, setEmpieza] = useState(true)
  // Mientras se teclea, las cantidades a un toque se quedan quietas.
  const [aUnToque, setAUnToque] = useState(CASO.antes?.monto ?? CASO.config.monto)
  const [nota, setNota] = useState<Nota | null>(CASO.nota ?? null)
  const [arrastra, setArrastra] = useState(CASO.arrastra ?? null)
  const lista = useRef<HTMLUListElement>(null)

  const { cajas, monto, reglas } = config
  const suya = cajas.find((c) => c.id === elegida)
  const sola = cajas.length === 1
  const deEsta = parte === 'retiros' ? reglas.retiro : montoDe(config, elegida)
  const [escrito, setEscrito] = useState(String(deEsta))
  const chocaCon = suya && texto !== null ? choca(config, suya.id, texto) : undefined

  const cambia = (nueva: Config, dice: Nota | null = { tipo: 'guardado' }) => {
    if (dice) setAntes(config)
    setConfig(nueva)
    setNota(dice)
  }
  const deshacer = () => {
    if (!antes) return
    momento('deshacer')
    if (elegida && !antes.cajas.some((c) => c.id === elegida)) setElegida(null)
    setConfig(antes)
    setAntes(null)
    setNota(null)
    setTexto(null)
  }
  const elige = (id: string | null) => {
    momento('opcion')
    setElegida(id)
    setTexto(null)
    setTeclado(false)
    if (nota?.tipo !== 'red') setNota(null)
  }
  const va = (a: Parte) => {
    setParte(a)
    elige(null)
  }
  const nueva = () => {
    const { config: c, id } = anadir(config)
    momento('agregar')
    cambia(c, null)
    setAntes(config)
    setElegida(id)
    setTexto(c.cajas.at(-1)!.nombre)
  }
  // El nombre se guarda al terminar. Vacío o repetido, se queda el que tenía.
  const termina = (c: Caja) => {
    const t = texto?.trim()
    if (t && t !== c.nombre && !choca(config, c.id, t)) cambia(cambiar(config, c.id, { nombre: t }))
    setTexto(null)
  }
  const quita = (c: Caja) => {
    if (c.turno) {
      momento('error')
      return setNota({ tipo: 'tiene', quien: c.turno.quien.split(' ')[0]!, desde: c.turno.desde })
    }
    momento('quitar')
    cambia(quitar(config, c.id), { tipo: 'quitada', nombre: c.nombre })
    setElegida(null)
    setTexto(null)
  }
  const ponMonto = (n: number) => (suya ? cambia(cambiar(config, suya.id, { monto: n })) : cambia({ ...config, monto: n }))
  const regla = (que: Partial<Reglas>) => cambia({ ...config, reglas: { ...reglas, ...que } })
  const teclea = () => {
    setEscrito(String(deEsta))
    setAUnToque(monto)
    setEmpieza(true)
    setTeclado(true)
  }
  const pulsar = (t: string) => {
    const e = teclear(empieza && t !== 'borrar' ? '' : escrito, t)
    setEscrito(e)
    setEmpieza(false)
    if (parte === 'retiros') regla({ retiro: Number(e || 0) })
    else ponMonto(Number(e || 0))
  }

  // ── Ordenar: el renglón se levanta y los demás le hacen lugar ──
  const toma = (c: Caja) => (e: PointerEvent<HTMLButtonElement>) => {
    const alto = e.currentTarget.closest('li')!.offsetHeight
    const desde = e.clientY
    let de = cajas.findIndex((x) => x.id === c.id)
    let orden = config
    const [primero, y0] = [config, desde - de * alto]
    e.currentTarget.setPointerCapture(e.pointerId)
    const sigue = (m: globalThis.PointerEvent) => {
      const a = Math.max(0, Math.min(cajas.length - 1, Math.round((m.clientY - y0) / alto)))
      if (a !== de) {
        momento('paso')
        orden = mover(orden, c.id, a)
        de = a
        setConfig(orden)
      }
      setArrastra({ id: c.id, dy: m.clientY - y0 - de * alto })
    }
    const suelta = () => {
      window.removeEventListener('pointermove', sigue)
      window.removeEventListener('pointerup', suelta)
      setArrastra(null)
      if (orden !== primero) setAntes(primero)
    }
    window.addEventListener('pointermove', sigue)
    window.addEventListener('pointerup', suelta)
  }

  // El nombre de la que se acaba de agregar queda listo para escribir encima.
  useEffect(() => {
    if (texto === null) return
    const c = lista.current?.querySelector('input')
    c?.closest('li')?.scrollIntoView({ block: 'nearest' })
    c?.focus({ preventScroll: true })
    c?.select()
  }, [elegida])

  // Mientras se escribe, el letrero de su cajón ya lo dice.
  const frente = useMemo(() => (suya && texto?.trim() ? { ...suya, nombre: texto } : (suya ?? cajas[0]!)), [suya, cajas, texto])
  const escena = useMemo<Escena>(() => {
    if (parte === 'corte') return { aqui: { ...cajonDe(cajas[0]!), llave: undefined }, pila: [], cocina: reglas.cocina }
    if (parte === 'retiros') return { aqui: { ...cajonDe(cajas[0]!), llave: undefined }, ...(reglas.retiro > 0 && { fondo: monto }), pila: [], retiro: reglas.retiro }
    return { aqui: cajonDe(frente), fondo: montoDe(config, frente.id), pila: cajas.filter((c) => c.id !== frente.id).map(cajonDe) }
  }, [config, parte, frente])

  const enlace = (dice: string, hace: () => void) => (
    <button type="button" className="ac-enlace" onClick={hace}>
      {dice}
    </button>
  )
  const aviso: ReactNode =
    nota?.tipo === 'guardado' ? (
      <>Guardado {enlace('Deshacer', deshacer)}</>
    ) : nota?.tipo === 'fallo' ? (
      <>
        <b role="alert">No se guardó</b> {enlace('Reintentar', () => setNota({ tipo: 'guardado' }))}
      </>
    ) : nota?.tipo === 'red' ? (
      <b role="status">Sin conexión. Se guarda al volver.</b>
    ) : null

  // ── La respuesta enorme de cada parte ──
  const dice = (() => {
    if (parte === 'corte')
      return {
        antes: 'De la propina, a cocina le toca',
        grande: <Tecleada texto={String(reglas.cocina)} prefijo="" sufijo="%" className="ac-cifra" />,
        pie: <Deslizador valor={reglas.cocina} alCambiar={(v) => regla({ cocina: v })} min={0} max={50} paso={5} etiqueta="Parte de la propina para cocina" texto={`${reglas.cocina} por ciento`} className="cj-desliza" />,
      }
    if (parte === 'retiros') {
      const rapida = !teclado && (RETIROS as readonly number[]).includes(reglas.retiro)
      return {
        antes: reglas.retiro ? 'Un retiro pide PIN desde' : 'Un retiro pide PIN',
        grande: reglas.retiro || teclado ? <Tecleada texto={vistoDe(teclado ? escrito : String(reglas.retiro))} className="ac-cifra" /> : 'Siempre',
        letras: reglas.retiro || teclado ? undefined : 'Siempre',
        pie: (
          <Segmentado
            etiqueta="Desde cuánto pide PIN un retiro"
            opciones={[...RETIROS.map((m) => ({ value: String(m), label: m ? mxn0(m) : 'Siempre' })), { value: 'otro', label: 'Otro' }]}
            valor={rapida ? String(reglas.retiro) : 'otro'}
            alCambiar={(v) => {
              if (v === 'otro') return teclea()
              setTeclado(false)
              regla({ retiro: Number(v) })
            }}
          />
        ),
      }
    }
    const montos = montosDe(teclado ? aUnToque : monto)
    return {
      antes: suya ? `${frente.nombre} abre con` : sola ? `${cajas[0]!.nombre} abre con` : 'Todas abren con',
      grande: <Tecleada texto={vistoDe(teclado && !CASO.teclado ? escrito : String(deEsta))} className="ac-cifra" />,
      pie: suya ? (
        <Segmentado
          etiqueta={`Con cuánto abre ${suya.nombre}`}
          opciones={[
            { value: 'todas', label: 'Como todas' },
            { value: 'otro', label: 'Otro' },
          ]}
          valor={teclado || suya.monto !== undefined ? 'otro' : 'todas'}
          alCambiar={(v) => {
            if (v === 'otro') return teclea()
            setTeclado(false)
            cambia(cambiar(config, suya.id, { monto: undefined }))
          }}
        />
      ) : (
        <Segmentado
          etiqueta="Con cuánto abren todas"
          opciones={[...montos.map((m) => ({ value: String(m), label: mxn0(m) })), { value: 'otro', label: 'Otro' }]}
          valor={teclado ? 'otro' : String(monto)}
          alCambiar={(v) => {
            if (v === 'otro') return teclea()
            setTeclado(false)
            ponMonto(Number(v))
          }}
        />
      ),
    }
  })()

  const renglon = (c: Caja) => {
    const si = c.id === elegida
    return (
      <li key={c.id} data-elegida={si ? '' : undefined} data-arrastra={arrastra?.id === c.id ? '' : undefined} style={arrastra?.id === c.id ? { transform: `translateY(${arrastra.dy}px)` } : undefined}>
        {si ? (
          <>
            <span className="cj-suya">
              <Cajita color={c.color} />
            </span>
            <input
              className="cj-nombre"
              aria-label="Nombre de la caja"
              aria-invalid={chocaCon ? true : undefined}
              value={texto ?? c.nombre}
              maxLength={24}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              onChange={(e) => setTexto(e.target.value)}
              onBlur={() => termina(c)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {!sola && (
              <button type="button" className="cj-quitar" aria-label={`Quitar ${c.nombre}`} onClick={() => quita(c)}>
                <Ico icon={Delete02Icon} size={19} />
              </button>
            )}
          </>
        ) : (
          <button type="button" className="cj-fila" onClick={() => elige(c.id)}>
            <Cajita color={c.color} />
            <strong translate="no">{c.nombre}</strong>
            {c.monto !== undefined && <span>{pesos(c.monto)}</span>}
          </button>
        )}
        {!sola && (
          <button type="button" className="cj-asa" aria-label={`Mover ${c.nombre}`} onPointerDown={toma(c)}>
            <Ico icon={DragDropVerticalIcon} size={18} stroke={2} />
          </button>
        )}
        {si && chocaCon && <small role="alert">Ya hay otra {chocaCon.nombre}</small>}
        {si && nota?.tipo === 'tiene' && (
          <small role="alert">
            {nota.quien} la tiene abierta desde las {nota.desde}. Primero, su corte.
          </small>
        )}
        {si && !chocaCon && (
          <span className="cj-colores" role="radiogroup" aria-label={`Color de ${c.nombre}`}>
            {LOS_COLORES.map((k, i) => (
              <button key={k} type="button" role="radio" aria-checked={k === c.color} aria-label={`Color ${i + 1}`} style={{ '--caja': k } as CSSProperties} onClick={() => (momento('opcion'), setConfig(cambiar(config, c.id, { color: k })))} />
            ))}
          </span>
        )}
      </li>
    )
  }

  return (
    <div className="ac cj" data-parte={parte} data-teclado={teclado ? '' : undefined} data-carga={CASO.carga ? '' : undefined}>
      <figure className="ac-mostrador">{!CASO.carga && <Mostrador escena={escena} alTocar={(id) => parte === 'abrir' && !sola && elige(id)} />}</figure>
      <Suelta i={0} className="cj-cabeza">
        {parte === 'abrir' ? (
          <Enlace a="configuracion" className="a-etiqueta cf-regreso">
            <Ico icon={ArrowLeft01Icon} size={17} />
            Configuración
          </Enlace>
        ) : (
          <button type="button" className="a-etiqueta cf-regreso" onClick={() => va('abrir')}>
            <Ico icon={ArrowLeft01Icon} size={17} />
            Cajas
          </button>
        )}
        <h1 tabIndex={-1}>{parte === 'abrir' ? 'Cajas' : 'Retiros y corte'}</h1>
        {parte !== 'abrir' && <Segmentado etiqueta="Qué se cambia" talla="md" opciones={DEMAS} valor={parte} alCambiar={va} />}
      </Suelta>
      <Suelta i={1} className="ac-dice">
        <p className="ac-antes">{dice.antes}</p>
        {CASO.carga ? (
          <span aria-hidden className="a-hueso cj-hueso-cifra" />
        ) : (
          <div data-larga={deEsta >= CIFRA_LARGA && parte !== 'corte' ? '' : undefined} className={cx('ac-grande', dice.letras && 'ac-palabra')} style={dice.letras ? vars({ '--letras': dice.letras.length }) : undefined}>
            {dice.grande}
          </div>
        )}
        <div className="ac-pie">{CASO.carga ? <span aria-hidden className="a-hueso cj-hueso-pie" /> : dice.pie}</div>
        {aviso && <p className="ac-nota">{aviso}</p>}
      </Suelta>

      {teclado ? (
        <Tarjeta i={2} hueco="ac-lista-hueco cj-abajo" className="ac-teclado">
          <Teclado entero etiqueta={parte === 'retiros' ? 'Desde cuánto pide PIN' : 'Con cuánto abren'} alPulsar={pulsar} />
          <Boton onClick={() => setTeclado(false)}>Listo</Boton>
        </Tarjeta>
      ) : parte === 'abrir' ? (
        <div className="ac-lista-hueco cj-abajo">
          <Tarjeta i={2} className="cj-lista">
            <ul ref={lista} aria-label="Cajas del negocio">
              {CASO.carga
                ? Array.from({ length: 4 }, (_, i) => (
                    <li key={i}>
                      <span aria-hidden className="a-hueso cj-hueso-fila" style={{ '--w': `${[22, 30, 26, 38][i]}%` } as CSSProperties} />
                    </li>
                  ))
                : (
                    <>
                      {!sola && (
                        <li data-elegida={elegida === null ? '' : undefined} className="cj-todas">
                          <button type="button" className="cj-fila" aria-pressed={elegida === null} onClick={() => elige(null)}>
                            <i aria-hidden className="cj-tiras">
                              {cajas.slice(0, 4).map((c) => (
                                <b key={c.id} style={{ background: c.color }} />
                              ))}
                            </i>
                            <strong>Todas</strong>
                            {elegida !== null && <span>{pesos(monto)}</span>}
                          </button>
                        </li>
                      )}
                      {cajas.map(renglon)}
                      {nota?.tipo === 'quitada' && (
                        <li className="cj-quitada" role="status">
                          Se quitó {nota.nombre}
                          {enlace('Deshacer', deshacer)}
                        </li>
                      )}
                    </>
                  )}
            </ul>
          </Tarjeta>
          <div className="cj-pies">
            {cajas.length < TOPE ? (
              <Boton antes={Add01Icon} disabled={CASO.carga} onClick={nueva}>
                Añadir caja
              </Boton>
            ) : (
              <p className="cj-tope">Caben hasta cuatro</p>
            )}
            <button type="button" className="cj-mas" onClick={() => va('retiros')}>
              Retiros y corte
              <Ico icon={ArrowRight01Icon} size={18} />
            </button>
          </div>
        </div>
      ) : (
        <Tarjeta i={2} hueco="ac-lista-hueco cj-abajo" className="cj-reglas">
          {parte === 'retiros' ? (
            <>
              <div>
                <span>Le pagan a proveedores</span>
                <Selector
                  etiqueta="Quién le paga a proveedores con dinero de la caja"
                  opciones={[
                    { value: 'ambos', label: 'Caja y almacén' },
                    { value: 'caja', label: 'Caja' },
                    { value: 'almacen', label: 'Almacén' },
                    { value: 'gerencia', label: 'Gerencia' },
                  ]}
                  valor={reglas.pagan}
                  alCambiar={(v) => regla({ pagan: v })}
                />
              </div>
              <div>
                <span>Cancelar lo ya enviado</span>
                <Selector
                  etiqueta="Quién cancela lo que ya se mandó a cocina"
                  opciones={[
                    { value: 'pin', label: 'Con PIN' },
                    { value: 'gerencia', label: 'Sólo gerencia' },
                  ]}
                  valor={reglas.cancela}
                  alCambiar={(v) => regla({ cancela: v })}
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="cj-comision">Comisión de la terminal</label>
                <span className="cj-pct a-hundido">
                  <input id="cj-comision" inputMode="decimal" autoComplete="off" value={String(reglas.comision / 100)} onChange={(e) => /^\d{0,2}(\.\d{0,2})?$/.test(e.target.value) && regla({ comision: Math.round(Number(e.target.value || 0) * 100) })} />%
                </span>
              </div>
              <div>
                <span>El corte sale en</span>
                <Selector
                  etiqueta="En qué sale el corte"
                  opciones={[
                    { value: 'ambos', label: 'Papel y PDF' },
                    { value: 'papel', label: 'Papel' },
                    { value: 'pdf', label: 'PDF' },
                  ]}
                  valor={reglas.sale}
                  alCambiar={(v) => regla({ sale: v })}
                />
              </div>
              <div>
                <span id="cj-costos">La caja ve los costos</span>
                <Interruptor activo={reglas.costos} alCambiar={(v) => regla({ costos: v })} rotulo="cj-costos" />
              </div>
            </>
          )}
        </Tarjeta>
      )}
    </div>
  )
}
