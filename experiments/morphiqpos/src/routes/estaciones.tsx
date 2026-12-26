import { Add01Icon, ArrowLeft01Icon, Delete02Icon, PencilEdit02Icon, Tick02Icon, VolumeHighIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { COLORES, COMO_SE_LLAMA, comoVa, DE_FABRICA, generalDe, lasQueVanAparte, paraNueva, partesDe, platillosDe, REGLA, TOPE, type Parte } from '~/data/estaciones'
import { COCINA } from '~/data/restaurante'
import { paraElPase } from '~/pase/del-negocio'
import { ElPase } from '~/pase/el-pase'
import { frase } from '~/pase/muestra'
import { conectada, MOTOR } from '~/site/datos/encendido'
import { ponerMia } from '~/site/mi-estacion'
import { seMueve, usePrefs } from '~/site/prefs'
import { Enlace, navegar } from '~/site/router'
import { Ico, teclasRadio, vars } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { useDeLado } from '~/ui/de-lado'
import { Interruptor } from '~/ui/entradas'
import { Menu, MenuDisparo, MenuGrupo, MenuLista, MenuOpcion, MenuRaya, MenuRotulo } from '~/ui/menus'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { Tecleada } from '~/ui/tecleada'

import { useEstado, type Estado } from './piezas/estaciones-estado'

// COCINA, su configuración (P07). El pase a todo lo ancho: cada estación es un carril con su comanda y sus platillos. Se
// toca un carril y abajo se dice cómo se llama y qué prepara. Todo se guarda solo.

/** El promedio de hoy, el mismo que enseña la Cocina de diario. Con el motor, el de los últimos siete días; si han sido muy pocas, no se dice. */
const salenEn = (de?: number | null) => (MOTOR ? de && `Salen en ${de} min` : `Hoy salen en ${COCINA.minutos} min`)
/** De dónde se viene. Con el motor, Configuración todavía no está: se regresa a Cocina. */
const REGRESO = conectada('configuracion') ? (['configuracion', 'Configuración'] as const) : (['cocina', 'Cocina'] as const)

const PARTES: readonly { value: Parte; label: string }[] = [
  { value: 'estaciones', label: 'Estaciones' },
  { value: 'tiempos', label: 'Tiempos' },
  { value: 'voz', label: 'Voz' },
  { value: 'vista', label: 'Vista' },
]

const Enlazado = ({ alTocar, children }: { alTocar: () => void; children: ReactNode }) => (
  <button type="button" className="ac-enlace" onClick={alTocar}>
    {children}
  </button>
)

/** Lo que se dijo de ese cambio, junto a lo que se tocó. */
function LaNota({ e: { nota, mal, parte, puedeDeshacer, al }, children }: { e: Estado; children?: ReactNode }) {
  const deshacer = puedeDeshacer && <Enlazado alTocar={al.deshacer}>Deshacer</Enlazado>
  if (mal) return <p className="ac-nota"><b role="alert">{mal}</b></p>
  if (!nota) return <p className="ac-nota es-sin">{children}</p>
  if (nota.tipo === 'guardando') return <p className="ac-nota"><span role="status">Guardando…</span></p>
  if (nota.tipo === 'no') return <p className="ac-nota"><b role="alert">{nota.porque}</b></p>
  if (nota.tipo === 'fallo') return <p className="ac-nota"><b role="alert">No se guardó</b> <Enlazado alTocar={al.reintentar}>Reintentar</Enlazado></p>
  if (nota.tipo === 'red') return <p className="ac-nota"><b role="status">Sin conexión. Se guarda al volver.</b> {deshacer}</p>
  return (
    <p className="ac-nota">
      <span>{nota.tipo === 'quitada' ? `Se quitó ${nota.nombre}. Lo suyo pasó a ${nota.a}.` : parte === 'estaciones' ? 'Guardado, desde la próxima comanda' : 'Guardado'}</span> {deshacer}
    </p>
  )
}

// ─── Estaciones ─────────────────────────────────────────────────────────────

function LaSuya({ e }: { e: Estado }) {
  const { suya, cocina, nombre, mal, al } = e
  const puesto = COLORES.findIndex((k) => k === suya.color)
  const cuantos = platillosDe(cocina, suya.id)
  return (
    <Suelta i={1} className="es-suya">
      <label className="es-nombre" style={vars({ '--mide': Math.min(1, Math.max(0.42, 10 / Math.max(1, (nombre ?? suya.nombre).length))) })}>
        <input
          aria-label="Nombre de la estación"
          aria-invalid={mal ? true : undefined}
          value={nombre ?? suya.nombre}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(x) => al.escribir(x.target.value)}
          onBlur={al.dejarNombre}
          onKeyDown={(x) => {
            if (x.key === 'Enter' && !x.nativeEvent.isComposing) x.currentTarget.blur()
            if (x.key === 'Escape') al.olvidarNombre()
          }}
        />
        <Ico icon={PencilEdit02Icon} size={20} />
      </label>
      <div className="es-traje">
        <span className="cj-colores es-colores" role="radiogroup" aria-label={`Color de ${suya.nombre}`}>
          {COLORES.map((k, i) => (
            <button key={k} type="button" role="radio" aria-checked={i === puesto} aria-label={COMO_SE_LLAMA[i]} tabIndex={i === Math.max(0, puesto) ? 0 : -1} style={vars({ '--caja': k })} onKeyDown={teclasRadio} onClick={() => al.pintar(k)} />
          ))}
        </span>
        {!suya.general && (
          <button type="button" className="cj-quitar" aria-label={`Quitar ${suya.nombre}`} onClick={al.quitar}>
            <Ico icon={Delete02Icon} size={19} />
          </button>
        )}
      </div>
      <LaNota e={e}>{cuantos ? `${cuantos} platillos de la carta` : 'Todavía no prepara nada'}</LaNota>
    </Suelta>
  )
}

function Prepara({ e }: { e: Estado }) {
  const { cocina, suya, al } = e
  const nuevas = paraNueva(cocina)
  const partes = partesDe(cocina)
  const nombreDe = (id: string) => partes.find((p) => p.id === id)?.nombre
  const general = generalDe(cocina)
  const deQuien = (id: string) => cocina.estaciones.find((x) => x.id === id)!
  return (
    <div className="es-abajo">
      <Tarjeta i={2} className="es-prepara">
        <h2>
          <span key={suya.id} className="a-cambia">
            {suya.nombre} prepara
          </span>
        </h2>
        <ul>
          {partes.map(({ id: c, nombre }) => {
            const quien = deQuien(cocina.de[c]!)
            const suyo = quien.id === suya.id
            const aparte = lasQueVanAparte(cocina, c)
            return (
              <li key={c}>
                <button type="button" className="es-parte" aria-pressed={suyo} aria-label={[nombre, !suyo && `hoy en ${quien.nombre}`, aparte].filter(Boolean).join(', ')} onClick={() => al.preparar(c)}>
                  <i aria-hidden style={vars({ '--suyo': quien.color })}>{suyo && <Ico icon={Tick02Icon} size={15} stroke={2.6} />}</i>
                  <strong>
                    {nombre}
                    {aparte && <small>{aparte}</small>}
                  </strong>
                  {!suyo && <span translate="no">{quien.nombre}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </Tarjeta>
      <div className="cj-pies es-pies">
        <p>Lo nuevo de la carta llega a {general.nombre}</p>
        {cocina.estaciones.length >= TOPE ? (
          <p className="cj-tope">Caben hasta seis</p>
        ) : (
          <Menu sencillo>
            <MenuDisparo render={<Boton antes={Add01Icon} />}>Añadir estación</MenuDisparo>
            <MenuLista side="top" align="end" sideOffset={12}>
              <MenuGrupo>
                <MenuRotulo>¿Qué va a preparar?</MenuRotulo>
                {nuevas.map((c) => (
                  <MenuOpcion key={c} onClick={() => al.anadir(c)}>
                    <span className="es-opcion">
                      {nombreDe(c)} <small>hoy en {deQuien(cocina.de[c]!).nombre}</small>
                    </span>
                  </MenuOpcion>
                ))}
              </MenuGrupo>
              <MenuRaya />
              <MenuOpcion onClick={() => al.anadir(null)}>Lo elijo después</MenuOpcion>
            </MenuLista>
          </Menu>
        )}
      </div>
    </div>
  )
}

// ─── Tiempos ────────────────────────────────────────────────────────────────

/** La regla de minutos, pareja con el riel: el ámbar y el rojo se arrastran, y las comandas de arriba envejecen. */
function Regla({ e: { cocina, al } }: { e: Estado }) {
  const barras = useRef<HTMLDivElement>(null)
  const cual = useRef<'ambar' | 'roja' | null>(null)
  const minutoEn = (x: PointerEvent) => {
    const r = barras.current!.getBoundingClientRect()
    return ((x.clientX - r.left) / r.width) * REGLA
  }
  const gesto = useDeLado({
    toma: (x) => {
      const m = minutoEn(x)
      cual.current = Math.abs(m - cocina.ambar) < Math.abs(m - cocina.roja) ? 'ambar' : 'roja'
      al.minuto(cual.current, m)
    },
    mueve: (x) => cual.current && al.minuto(cual.current, minutoEn(x)),
    suelta: () => (cual.current = null),
  })
  const teclas = (que: 'ambar' | 'roja') => (x: KeyboardEvent) => {
    const paso = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[x.key]
    if (!paso) return
    x.preventDefault()
    al.minuto(que, cocina[que] + paso)
  }
  return (
    <div className="es-regla">
      <div
        ref={barras}
        className="es-barras"
        {...gesto}
      >
        {Array.from({ length: REGLA + 1 }, (_, i) => (
          <i key={i} aria-hidden data-como={comoVa(i, cocina)} style={vars({ '--en': i / REGLA })} />
        ))}
        {(['ambar', 'roja'] as const).map((que) => (
          <button key={que} type="button" role="slider" className="es-tope" data-que={que} aria-label={que === 'ambar' ? 'Va bien hasta' : 'Se atrasa a los'} aria-valuemin={que === 'ambar' ? 1 : cocina.ambar + 1} aria-valuemax={que === 'ambar' ? cocina.roja - 1 : REGLA} aria-valuenow={cocina[que]} aria-valuetext={`${cocina[que]} minutos`} style={vars({ '--en': cocina[que] / REGLA })} onKeyDown={teclas(que)}>
            <span />
          </button>
        ))}
      </div>
      <p aria-hidden>
        {[0, 5, 10, 15, 20, 25, 30].map((m) => (
          <span key={m} style={vars({ '--en': m / REGLA })}>
            {m}
            {m === REGLA && ' min'}
          </span>
        ))}
      </p>
    </div>
  )
}

const Minutos = ({ dice, v, que }: { dice: string; v: number; que: string }) => (
  <div data-que={que}>
    <p className="ac-antes">{dice}</p>
    <div className="ac-grande">
      <Tecleada texto={String(v)} prefijo="" sufijo="min" className="ac-cifra es-cifra" />
    </div>
  </div>
)

function Tiempos({ e }: { e: Estado }) {
  const { cocina, al } = e
  const otros = cocina.ambar !== DE_FABRICA.ambar || cocina.roja !== DE_FABRICA.roja
  return (
    <>
      <Regla e={e} />
      <Suelta i={1} className="es-minutos">
        <Minutos que="ambar" dice="Va bien hasta" v={cocina.ambar} />
        <Minutos que="roja" dice="Se atrasa a los" v={cocina.roja} />
        <div className="es-dicho">
          {/* Lo que de veras tardan: con eso se decide. */}
          {salenEn(cocina.salenEn) && <p>{salenEn(cocina.salenEn)}</p>}
          <LaNota e={e} />
          {otros && <Enlazado alTocar={al.recomendados}>Volver a {DE_FABRICA.ambar} y {DE_FABRICA.roja}</Enlazado>}
        </div>
      </Suelta>
    </>
  )
}

// ─── Voz ────────────────────────────────────────────────────────────────────

function Voz({ e }: { e: Estado }) {
  const { cocina, suya, al } = e
  return (
    <>
      <Suelta i={1} className="es-suya es-voz">
        <p className="ac-antes">Al llegar una comanda, este aparato</p>
        <div className="ac-grande ac-palabra es-palabra">
          <Cambia key={String(cocina.lee)}>{cocina.lee ? 'la lee' : 'no suena'}</Cambia>
        </div>
        <Segmentado
          etiqueta="Leer las comandas"
          opciones={[
            { value: 'si', label: 'La lee' },
            { value: 'no', label: 'No suena' },
          ]}
          valor={cocina.lee ? 'si' : 'no'}
          alCambiar={(v) => al.leer(v === 'si')}
        />
        <LaNota e={e} />
      </Suelta>
      <div className="es-abajo">
        <Tarjeta i={2} className="cj-reglas es-dice">
          <div data-tenue={cocina.lee ? undefined : ''}>
            <q>{frase(paraElPase(cocina), suya.id)}</q>
            <Boton tono="secundario" antes={VolumeHighIcon} onClick={al.oir}>
              Oír
            </Boton>
          </div>
          {cocina.lee && (
            <div>
              <span>También cuando una se atrasa</span>
              <Interruptor etiqueta="Avisar cuando una comanda se atrasa" activo={cocina.avisa} alCambiar={al.avisar} />
            </div>
          )}
        </Tarjeta>
      </div>
    </>
  )
}

// ─── Vista ──────────────────────────────────────────────────────────────────

/** Cómo ve la Cocina de diario quien elige su estación: sus tarjetas de siempre o sus papeles con el pase. */
function Vista({ e }: { e: Estado }) {
  const { cocina, suya, al } = e
  const { version } = usePrefs()
  return (
    <>
      <Suelta i={1} className="es-suya es-voz">
        <p className="ac-antes">La vista por estación está</p>
        <div className="ac-grande ac-palabra es-palabra">
          <Cambia key={String(cocina.porEstacion)}>{cocina.porEstacion ? 'prendida' : 'apagada'}</Cambia>
        </div>
        <Segmentado
          etiqueta="Vista por estación"
          opciones={[
            { value: 'no', label: 'Apagada' },
            { value: 'si', label: 'Prendida' },
          ]}
          valor={cocina.porEstacion ? 'si' : 'no'}
          alCambiar={(v) => al.verPorEstacion(v === 'si')}
        />
        <LaNota e={e}>{version === 'ligera' ? 'Este aparato va en versión ligera: siempre ve tarjetas' : null}</LaNota>
      </Suelta>
      <div className="es-abajo">
        <Tarjeta i={2} className="cj-reglas es-dice">
          <div>
            <p>{cocina.porEstacion ? 'Al elegir una estación en Cocina, sus comandas cuelgan en papel y abajo se junta cada mesa.' : 'Al elegir una estación en Cocina, se quedan sus tarjetas, como siempre.'}</p>
            <Boton
              tono="secundario"
              onClick={() => {
                ponerMia({ id: suya.id })
                navegar('cocina')
              }}
            >
              Abrir {suya.nombre}
            </Boton>
          </div>
        </Tarjeta>
      </div>
    </>
  )
}

export default function Estaciones() {
  const e = useEstado()
  const { cocina, parte, suya, al } = e
  const tira = useRef<HTMLDivElement>(null)
  // En el teléfono la tira se desliza: la elegida siempre queda a la vista.
  useEffect(() => {
    const t = tira.current
    const b = t?.querySelector('[aria-checked=true]')?.getBoundingClientRect()
    if (t && b) t.scrollBy({ left: b.left + b.width / 2 - t.getBoundingClientRect().left - t.clientWidth / 2, behavior: seMueve() ? 'smooth' : 'auto' })
  }, [suya.id, suya.nombre, parte, e.carga])
  return (
    <div className="ac cj es" data-parte={parte} data-cuantas={cocina.estaciones.length}>
      <Suelta i={0} className="cj-cabeza es-cabeza">
        <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          {REGRESO[1]}
        </Enlace>
        <h1 tabIndex={-1}>Cocina</h1>
        <Segmentado etiqueta="Qué se cambia" talla="md" opciones={PARTES} valor={parte} alCambiar={al.ir} />
      </Suelta>
      <figure className="es-pase">
        {!e.carga && <ElPase vestido={e.vestido} alElegir={al.elegir} alMover={al.moverDibujo} />}
      </figure>
      {e.noLlega ? (
        <p className="ac-nota"><b role="alert">No se pudo abrir. {e.noLlega}</b></p>
      ) : e.carga ? (
        <div className="es-carga" role="status" aria-label="Cargando">
          <span className="a-hueso" />
          <span className="a-hueso" />
          <span className="a-hueso" />
        </div>
      ) : (
        <>
          {/* Los carriles se tocan en el pase; con el teclado y en el teléfono, aquí. */}
          {parte !== 'tiempos' && cocina.estaciones.length > 1 && (
            <div className="es-cuales" ref={tira}>
              <Segmentado etiqueta="Estación" talla="md" opciones={cocina.estaciones.map((x) => ({ value: x.id, label: x.nombre }))} valor={suya.id} alCambiar={al.elegir} />
            </div>
          )}
          {parte === 'estaciones' && (
            <>
              <LaSuya key={suya.id} e={e} />
              <Prepara e={e} />
            </>
          )}
          {parte === 'tiempos' && <Tiempos e={e} />}
          {parte === 'voz' && <Voz e={e} />}
          {parte === 'vista' && <Vista e={e} />}
        </>
      )}
    </div>
  )
}
