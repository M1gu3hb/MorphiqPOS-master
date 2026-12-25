import { Invoice01Icon, Link01Icon, Money03Icon, Notification03Icon } from '@hugeicons/core-free-icons'
import { Fragment, type CSSProperties, type ReactNode } from 'react'

import { comoSeLlama } from '~/data/mapa'
import { enLista } from '~/data/grupos'
import { mxn0 } from '~/data/restaurante'
import { estadoVisual, META_ESPERA, PLANO, type Forma, type Mesa } from '~/data/salon'
import { nombreDeMesa, zonas } from '~/site/sesion'

import { cx, Ico } from './base'
import { cocinaEnCorto, SelloCocina } from './vuelta-cocina'

// La mesa como objeto: una tabla con sus sillas alrededor, vista desde arriba. El estado se lee por la forma,
// el material y lo que pasa con las sillas, no por un relleno de color (once estados, ver ESTADOS en data/salon.ts):
//   libre: cristal hueco, sillas en su lugar · reservada: una costura de puntos en la orilla y la hora
//   sentada: sillas ocupadas, tabla hueca con filo de tinta · esperando: un arco fino que recorre la orilla
//   según lo que llevan esperando, y que se cierra en ámbar al pasar la meta · comiendo: cristal macizo
//   cuenta: macizo con el ticket en la orilla · por cobrar: macizo con el canto encendido en ámbar y el billete
//   por limpiar: cristal esmerilado y las sillas movidas, como las dejan al irse · llamando: una onda que sale
//   de la mesa y la campana · unida: contorno doble y el puente del plano · fuera: hundida, con las sillas
//   metidas y una raya fina.
// Lo que la mesa tiene en cocina va aparte, en una cuenta de vidrio en su orilla (el sello de la ida y vuelta,
// ui/idavuelta.tsx): va en camino, llegó, cuántas piezas lleva, está lista en el pase o no llegó.
// Cada estado entra o sale con transiciones de CSS (interrumpibles): la mesa se transforma en su lugar. En
// «calma» o con movimiento reducido las capas sólo se funden y nada late.

type Silla = { x: number; y: number; w: number; h: number; giro: number }

/** Una silla mide lo mismo, crezca lo que crezca la mesa (en puntos del plano). `mete`: de la orilla a la tabla. */
const SILLA = { w: 3.3, h: 1.1, orilla: 0.6, mete: 1.6 }

/** Una silla de una redonda, mirando al centro desde ese ángulo (0 es arriba). */
function enRedondo(m: Mesa, giro: number): Silla {
  const r = (giro * Math.PI) / 180
  const radio = 50 - (SILLA.orilla / m.w) * 100
  return { x: 50 + radio * Math.sin(r), y: 50 - radio * Math.cos(r), w: (SILLA.w / m.w) * 100, h: (SILLA.h / m.h) * 100, giro }
}

/** Tantas sillas en cada lado, repartidas parejo. En una redonda, cada lado es su cuarto de orilla. */
function sillasPorLado(m: Mesa, lados: readonly number[]): Silla[] {
  const w = (SILLA.w / m.w) * 100
  const h = (SILLA.h / m.h) * 100
  const ox = (SILLA.orilla / m.w) * 100
  const oy = (SILLA.orilla / m.h) * 100
  return lados.flatMap((cuantas, lado) =>
    Array.from({ length: cuantas }, (_, k) => {
      const parte = (k + 0.5) / cuantas
      if (m.forma === 'redonda') return enRedondo(m, lado * 90 + (parte - 0.5) * 90)
      const t = 12 + parte * 76
      return { x: lado === 1 ? 100 - ox : lado === 3 ? ox : t, y: lado === 0 ? oy : lado === 2 ? 100 - oy : t, w, h, giro: lado * 90 }
    }),
  )
}

/** La mesa que creció: las mismas sillas, repartidas en su orilla. */
function sillasDeGrande(m: Mesa): Silla[] {
  if (m.forma === 'cuadrada') return sillasPorLado(m, [0, 1, 2, 3].map((k) => Math.floor((m.sillas + 3 - k) / 4)))
  return Array.from({ length: m.sillas }, (_, k) => enRedondo(m, ((k + 0.5) * 360) / m.sillas))
}

/** La tabla de una mesa que creció deja a sus sillas el mismo lugar que una de siempre. */
function huecoDeTabla(m: Mesa): CSSProperties | undefined {
  const conSillasALosLados = m.forma === 'larga' && m.lados && (m.lados[1] || m.lados[3])
  const grande = (m.forma === 'redonda' || m.forma === 'cuadrada') && m.w > 11
  return conSillasALosLados || grande ? { inset: `${(SILLA.mete / m.h) * 100}% ${(SILLA.mete / m.w) * 100}%` } : undefined
}

/** El nombre se escribe tan grande como quepa su palabra más larga (styles/partes/salon-plano.css). `--ancho`: lo que deja la orilla. */
function letrasDe({ nombre = '', forma }: Mesa): CSSProperties {
  const palabras = nombre.split(' ')
  const ancho = forma === 'larga' || forma === 'cuadrada' ? 88 : palabras.length === 1 ? 84 : 80
  return { '--letras': Math.max(...palabras.map((p) => p.length)), '--ancho': ancho } as CSSProperties
}

/** Un nombre que se parte entre palabras; la palabra que ni sola cabe acaba en puntos suspensivos. */
export const EnPalabras = ({ de }: { de: string }): ReactNode =>
  de.split(' ').map((p, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="a-palabra">{p}</span>
    </Fragment>
  ))

/** Dónde va cada silla, en % de la caja de la mesa. */
function sillasDe(m: Mesa): Silla[] {
  if (m.forma === 'banco') return []
  if (m.lados) return sillasPorLado(m, m.lados)
  if (m.w > 11 && m.forma !== 'larga') return sillasDeGrande(m)
  if (m.forma === 'larga') {
    const porLado = Math.ceil(m.sillas / 2)
    const ancho = (86 / porLado) * 0.6
    return Array.from({ length: m.sillas }, (_, k) => {
      const abajo = k >= porLado
      const j = abajo ? k - porLado : k
      return { x: 7 + ((j + 0.5) / porLado) * 86, y: abajo ? 94.5 : 5.5, w: ancho, h: 10, giro: abajo ? 180 : 0 }
    })
  }
  // Redonda o cuadrada: repartidas en círculo. Con dos, una frente a otra a los lados.
  const inicio = m.sillas === 2 ? 90 : m.forma === 'cuadrada' ? 0 : 45
  return Array.from({ length: m.sillas }, (_, k) => {
    const giro = inicio + (k * 360) / m.sillas
    const r = (giro * Math.PI) / 180
    return { x: 50 + 44.5 * Math.sin(r), y: 50 - 44.5 * Math.cos(r), w: 30, h: 10, giro }
  })
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

const NOMBRE_DICHO: Record<Mesa['estado'], string> = {
  libre: 'libre',
  reservada: 'reservada',
  sentada: 'con gente sentada que todavía no pide',
  esperando: 'esperando la comida',
  comiendo: 'comiendo',
  cuenta: 'pidieron la cuenta',
  cobrar: 'por cobrar, la cuenta ya está en la mesa',
  limpiar: 'pagada, por limpiar',
  llamando: 'llama al mesero',
  unida: 'unida a otra mesa',
  fuera: 'fuera de servicio',
}

/** Le pusieron nombre: su número ya no se ve en ningún lado. */
const seLlama = (n: number) => nombreDeMesa(n) !== `Mesa ${n}`
const susOtras = (m: Mesa) => m.grupo?.filter((n) => n !== m.n) ?? (m.unidaCon === undefined ? [] : [m.unidaCon])

/** Lo que dice el lector de pantalla: la mesa, su estado y lo que importa de ese estado. */
export const dicho = (m: Mesa) => {
  const v = estadoVisual(m)
  const zona = zonas()[m.zona]?.nombre.toLowerCase()
  const lugar = `${m.nombre ?? `Mesa ${m.n}`}${zona ? `, ${zona}` : ''}`
  // `parcial`: lo que el motor todavía no manda (desde cuándo esperan o pidieron la cuenta) no se dice.
  const gente = `${plural(m.comensales, 'persona', 'personas')}, ${plural(m.minutos, 'minuto', 'minutos')}${m.parcial && m.consumo === 0 ? '' : `, ${mxn0(m.consumo)}`}`
  let resto: string
  if (v === 'libre') resto = `${plural(m.sillas, 'lugar', 'lugares')}`
  else if (v === 'reservada') resto = m.reserva ? `a las ${m.reserva.hora} para ${m.reserva.personas}` : ''
  else if (v === 'fuera') resto = m.motivo ?? ''
  else if (v === 'limpiar') resto = m.parcial ? '' : m.pagoHace ? `se cobró hace ${plural(m.pagoHace, 'minuto', 'minutos')}` : 'se acaba de cobrar'
  else if (m.parcial && v !== 'unida') resto = gente
  else if (v === 'esperando') resto = `${gente}, esperan la comida hace ${m.espera ?? 0} de ${META_ESPERA} minutos`
  else if (v === 'cuenta' || v === 'cobrar') resto = `${gente}, la pidieron hace ${plural(m.cuentaHace ?? 0, 'minuto', 'minutos')}`
  else if (v === 'unida') resto = `con ${enLista(susOtras(m).map((n) => (seLlama(n) ? nombreDeMesa(n) : `la mesa ${n}`)))}, ${gente}`
  else resto = gente
  const llama = m.estado === 'llamando' ? `${m.llamada?.motivo === 'tiempo' ? 'se pasó el tiempo, la mesa llama' : 'llama al mesero'} hace ${plural(m.llamada?.hace ?? 0, 'minuto', 'minutos')}; estaba ${NOMBRE_DICHO[v]}` : NOMBRE_DICHO[v]
  const cocina = m.cocina ? `su comanda ${cocinaEnCorto[m.cocina.fase]}` : ''
  return [lugar, llama, resto, cocina].filter(Boolean).join(', ')
}

/** Lo que se lee bajo el número: el tiempo, la hora de la reserva o nada. */
export const datoDe = (m: Mesa, corto = false) => {
  const v = estadoVisual(m)
  if (v === 'libre') return corto ? `${m.sillas} lug.` : undefined
  if (v === 'reservada') return m.reserva?.hora
  if (v === 'fuera') return corto ? 'fuera' : undefined
  if (v === 'limpiar') return corto ? 'limpiar' : m.parcial ? undefined : `${m.pagoHace ?? 0}\u00a0min`
  // En un grupo grande no caben todas: la que lleva la cuenta dice cuántas son, y las demás con cuál van.
  if (v === 'unida') return m.grupo && m.grupo.length > 2 && m.grupo[0] === m.n ? `${m.grupo.length} mesas` : m.unidaCon !== undefined && seLlama(m.unidaCon) ? 'unida' : `con ${m.unidaCon}`
  // Lo que pide que alguien vaya: la comida ya salió, o la comanda no llegó.
  if (m.cocina?.fase === 'listo' && (v === 'esperando' || v === 'comiendo')) return 'lista'
  if (m.cocina?.fase === 'fallo') return 'no llegó'
  if (v === 'esperando' && !m.parcial) return `${m.espera ?? 0}\u00a0min`
  return `${m.minutos}\u00a0min`
}

/**
 * Las marcas de la orilla, cuentas de vidrio con su ícono en tinta: el ticket de la cuenta pedida, el billete de la
 * que está por cobrar, la campana de la llamada y la cadena de las unidas (en el plano ya lo dice el puente).
 */
function marcasDe(m: Mesa, conPuente?: boolean) {
  const v = estadoVisual(m)
  const lista: { id: string; icono: typeof Invoice01Icon; tono: 'tinta' | 'alerta' }[] = []
  if (v === 'cuenta') lista.push({ id: 'ticket', icono: Invoice01Icon, tono: 'tinta' })
  if (v === 'cobrar') lista.push({ id: 'cobro', icono: Money03Icon, tono: 'alerta' })
  if (v === 'unida' && !conPuente) lista.push({ id: 'cadena', icono: Link01Icon, tono: 'tinta' })
  if (m.estado === 'llamando') lista.push({ id: 'campana', icono: Notification03Icon, tono: 'alerta' })
  return lista
}

function Marcas({ mesa, conPuente }: { mesa: Mesa; conPuente?: boolean }) {
  // El sello de cocina tiene su esquina (arriba a la izquierda); las demás marcas se acomodan alrededor.
  const lados = mesa.cocina ? (['derecha', 'abajo'] as const) : (['derecha', 'izquierda'] as const)
  return (
    <>
      {mesa.cocina && <SelloCocina key="cocina" de={mesa.cocina} talla="chica" className="a-mesa-sello" />}
      {marcasDe(mesa, conPuente).map((k, i) => (
        <span key={k.id} className="a-mesa-marca" data-tono={k.tono} data-lado={lados[i] ?? 'abajo'}>
          <Ico icon={k.icono} size={11} stroke={2} />
        </span>
      ))}
    </>
  )
}

/** El radio de la orilla de cada forma, para que el trazo la siga (sin viewBox: las unidades son px). */
const RADIO: Record<Forma, string> = { redonda: '50%', banco: '50%', cuadrada: '26%', larga: '18' }
/** El de la ficha del selector: su radio de control menos el borde. */
const RADIO_FICHA = '14.5'

/** Lo que va de la espera: antes de la comanda, nada; esperando, lo que llevan de la meta; después, completo. */
function avanceEspera(m: Mesa) {
  const v = estadoVisual(m)
  if (v === 'esperando') return Math.min(1, (m.espera ?? 0) / META_ESPERA)
  return v === 'libre' || v === 'reservada' || v === 'sentada' || v === 'fuera' ? 0 : 1
}

/**
 * El trazo fino de la orilla: la costura de puntos de «reservada» y el arco de «esperando» sobre su pista. El arco
 * arranca arriba y avanza en el sentido del reloj; al servir se cierra y se funde en la tabla maciza.
 */
function Trazo({ mesa, radio }: { mesa: Mesa; radio: string }) {
  const pasada = estadoVisual(mesa) === 'esperando' && (mesa.espera ?? 0) >= META_ESPERA
  const geo = { width: '100%', height: '100%', rx: radio, ry: radio }
  return (
    <svg aria-hidden className="a-mesa-trazo" data-pasada={pasada ? '' : undefined}>
      <rect className="a-mesa-costura" {...geo} />
      <rect className="a-mesa-pista" {...geo} />
      <rect className="a-mesa-arco" {...geo} pathLength={100} style={{ strokeDashoffset: 100 - avanceEspera(mesa) * 100 }} />
    </svg>
  )
}

/** Las capas de material dentro de la tabla: el esmerilado de «por limpiar» y la raya de «fuera». */
function Capas() {
  return (
    <span aria-hidden className="a-mesa-capas">
      <span className="a-mesa-escarcha" />
      <span className="a-mesa-tacha" />
    </span>
  )
}

/** La mesa entera, sin botón: sillas, tabla con sus capas, marcas y los anillos de «llamando». */
function Cuerpo({ mesa, sinNumero, conPuente }: { mesa: Mesa; sinNumero?: boolean; conPuente?: boolean }) {
  const v = estadoVisual(mesa)
  const dato = datoDe(mesa)
  return (
    <>
      {sillasDe(mesa).map((s, k) => (
        <i
          key={k}
          className="a-mesa-silla"
          data-ocupada={k < mesa.comensales ? '' : undefined}
          // `--a-par`: hacia qué lado se ladea cada silla cuando la mesa queda por limpiar.
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, rotate: `${s.giro}deg`, '--a-par': k % 2 ? 1 : -1.3 } as CSSProperties}
        />
      ))}
      <span className="a-mesa-llama" />
      <span className="a-mesa-tabla" data-estado={v} style={huecoDeTabla(mesa)}>
        <Capas />
        <Trazo mesa={mesa} radio={RADIO[mesa.forma]} />
        {!sinNumero &&
          (mesa.nombre ? (
            <span className="a-mesa-numero a-mesa-nombre" data-con-dato={dato ? '' : undefined} style={letrasDe(mesa)}>
              <EnPalabras de={mesa.nombre} />
            </span>
          ) : (
            <span className="a-mesa-numero">{mesa.n}</span>
          ))}
        {!sinNumero && dato && <span className="a-mesa-dato">{dato}</span>}
      </span>
      <Marcas mesa={mesa} conPuente={conPuente} />
    </>
  )
}

export function MesaObjeto({
  mesa,
  elegida,
  apagada,
  deshabilitada,
  noRecibe,
  recibe,
  enPlano,
  conPuente,
  alElegir,
  className,
  style,
}: {
  mesa: Mesa
  elegida?: boolean
  /** Fuera del filtro: se queda en su sitio, tenue. */
  apagada?: boolean
  deshabilitada?: boolean
  /** En una mudanza, no puede recibirla: se queda enfocable (no se pierde en el recorrido), pero no hace nada. */
  noRecibe?: boolean
  /** Le están arrastrando otra encima: si se puede unir, o no. */
  recibe?: 'si' | 'no'
  /** Colocada por sus coordenadas dentro del plano (si no, fluye como cualquier botón). */
  enPlano?: boolean
  /** El plano ya dibuja el puente con su pareja: no lleva eslabón. */
  conPuente?: boolean
  alElegir?: (m: Mesa) => void
  className?: string
  style?: CSSProperties
}) {
  const lugar: CSSProperties = enPlano
    ? { position: 'absolute', left: `${(mesa.x / PLANO.ancho) * 100}%`, top: `${(mesa.y / PLANO.alto) * 100}%`, width: `${(mesa.w / PLANO.ancho) * 100}%`, translate: '-50% -50%' }
    : { width: `calc(${mesa.w} * var(--a-mesa-u, 7.4px))` }
  return (
    <button
      type="button"
      className={cx('a-mesa', className)}
      data-estado={estadoVisual(mesa)}
      data-llamando={mesa.estado === 'llamando' ? '' : undefined}
      data-forma={mesa.forma}
      data-mesa={mesa.n}
      data-apagada={apagada ? '' : undefined}
      data-recibe={recibe}
      aria-pressed={elegida ?? undefined}
      aria-label={noRecibe ? `${dicho(mesa)}, no puede recibirla` : dicho(mesa)}
      aria-disabled={noRecibe ? 'true' : undefined}
      disabled={deshabilitada}
      onClick={() => alElegir?.(mesa)}
      style={{ ...lugar, aspectRatio: `${mesa.w} / ${mesa.h}`, ...style }}
    >
      <span aria-hidden className="contents">
        <Cuerpo mesa={mesa} conPuente={conPuente} />
      </span>
    </button>
  )
}

/** Una mesa de adorno (la leyenda, las muestras): la misma figura, sin botón y sin número. */
export function FiguraMesa({ mesa, tamano = '2.5rem', className }: { mesa: Mesa; tamano?: string; className?: string }) {
  return (
    <span aria-hidden className={cx('a-mesa a-mesa-figura', className)} data-estado={estadoVisual(mesa)} data-llamando={mesa.estado === 'llamando' ? '' : undefined} data-forma={mesa.forma} style={{ width: tamano, aspectRatio: '1' }}>
      <Cuerpo mesa={mesa} sinNumero />
    </span>
  )
}

/**
 * Selector de mesa: todas las mesas en una retícula compacta, por zona, para elegir una. Es un grupo de
 * botones (uno solo presionado). `puede` decide cuáles se pueden elegir (por ejemplo, sólo las que tienen gente).
 * Cada ficha dice su estado con la misma forma que la mesa del mapa.
 */
export function SelectorMesa({ mesas, valor, alElegir, puede, className }: { mesas: readonly Mesa[]; valor: number | null; alElegir: (n: number) => void; puede?: (m: Mesa) => boolean; className?: string }) {
  const secciones = Object.entries(zonas()).map(([z, { nombre }]) => ({ z, nombre, mesas: mesas.filter((m) => m.zona === z) })).filter((x) => x.mesas.length > 0)
  return (
    <div role="group" aria-label="Mesa" className={cx('grid gap-5', className)}>
      {secciones.map(({ z, nombre, mesas: suyas }) => (
        <div key={z}>
          <p className="a-etiqueta">{nombre}</p>
          <div className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2">
            {suyas.map((m) => {
              const elegida = m.n === valor
              const ok = puede ? puede(m) : true
              return (
                <button key={m.n} type="button" aria-pressed={elegida} aria-label={dicho(m)} disabled={!ok} className="a-mesa-ficha" data-estado={estadoVisual(m)} data-llamando={m.estado === 'llamando' ? '' : undefined} onClick={() => alElegir(m.n)}>
                  <Capas />
                  {/* La que no se puede elegir queda en su número, apagada: el trazo, el dato y los sellos a este tamaño sólo estorban. */}
                  {ok && <Trazo mesa={m} radio={RADIO_FICHA} />}
                  <span className={m.nombre ? 'a-mesa-ficha-n a-mesa-ficha-nombre' : 'a-mesa-ficha-n'}>{comoSeLlama(m)}</span>
                  {ok && <span className="a-mesa-ficha-dato">{datoDe(m, true)}</span>}
                  {ok && <Marcas mesa={m} />}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
