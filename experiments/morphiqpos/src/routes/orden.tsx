import { Add01Icon, Alert02Icon, ArrowRight01Icon, Cancel01Icon, ChefHatIcon, CreditCardIcon, Invoice01Icon, Refresh01Icon, Search01Icon, SlidersHorizontalIcon, Table01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'

import { GlassLayer } from '@/components/liquid-glass/glass-layer'

import { faseDeComanda, lineaDePieza, nombreDePieza, type Comanda as ComandaCocina, type Pieza } from '~/data/cocina'
import { desgloseDe, nombreDelIva } from '~/data/iva'
import { esDeLlevar, horaDe } from '~/data/llevar'
import { cartaViva, CATEGORIAS, importeDe, MARCAS, opcionesDe, pideElegir, piezasDe, platillo as platilloDe, porCuanto, resumenDe, seElige, totalDe, type Categoria, type Como, type Linea, type Opciones, type Platillo } from '~/data/menu'
import { enDinero, enServicio, esperaCobro, MESEROS, mxn } from '~/data/restaurante'
import { momento } from '~/momentos'
import { estadoVisual, type Mesa } from '~/data/salon'
import { delPortal } from '~/portal/entrada'
import { deQuienes } from '~/portal/pedido'
import { enCarta, useCarta } from '~/site/carta'
import { MOTOR } from '~/site/datos/encendido'
import { useNav } from '~/site/nav'
import { usePedidoDe } from '~/site/llevar'
import { usePersona } from '~/site/persona'
import { navegar } from '~/site/router'
import { seMueve, useEfectivo, usePrefs } from '~/site/prefs'
import { puede } from '~/site/routes'
import { LaMesa, mesaEnFrase } from '~/site/nombres'
import { agregar, cambiarCantidad, cuentaDe, elegirMesa, enviarACocina, faltanPorServir, hayDinero, ivaDe, lineasDe, nombreDeMesa, pedirCuenta, porSalir, regresarLinea, reintentarEnvio, restaurarMesa, rondaAbierta, rondasDe, sesion, useSesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'
import { cx, Ico, useMedia, vars } from '~/ui/base'
import { antesDeCambiar, Cambia } from '~/ui/cambia'
import { Cifra } from '~/ui/cifra'
import { BotonElegido, Grupos, useEleccion, type Eleccion } from '~/ui/comanda/eleccion'
import { HojaLinea } from '~/ui/comanda/hoja-linea'
import { Boton, BotonEnlace, BotonLiquido } from '~/ui/controles'
import { conElDescuento } from '~/ui/cuenta/descuento-avisa'
import { Estado } from '~/ui/estado'
import { Contador } from '~/ui/entradas'
import { useConstruye } from '~/ui/construir'
import { retrasarEntradas, useConLaGota, useEstirar } from '~/ui/estirar'
import { calentarGota, soltarGota, type Destino } from '~/ui/gota'
import { ElegirMesa } from '~/ui/elegir-mesa'
import { adelantaFotos, PlatilloFoto, SombraSinFoto, useModoFoto } from '~/ui/platillo-foto'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableNota, DesplegableTitulo } from '~/ui/menus'
import { BolsaMini } from '~/ui/llevar/mini'
import { DeQuienes } from '~/ui/mesas/pide-la-mesa'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { cocinaEnCorto, mostrarRonda, RondaCocina, SelloCocina } from '~/ui/vuelta-cocina'
import { SinMesas } from '~/ui/mesas/sin-mesas'
import { YA_COBRADO } from '~/ui/mesas/ya-cobrado'

// Tomar orden: la carta a la izquierda, la comanda a la derecha. Un toque agrega; el contador crece en
// la ficha; lo que lleva opciones se personaliza en una hoja. Lo nuevo se manda a cocina de un golpe.

const piezas = (n: number) => (n === 1 ? '1 pieza' : `${n} piezas`)
/** Para buscar sin fijarse en acentos ni mayúsculas. */
const sinAcentos = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

// ─── La carta ───────────────────────────────────────────────────────────────

const TALLAS = '(min-width: 640px) 17rem, 12rem'
// Las de la primera sección, desde que se baja esta pantalla: al acercarse a su enlace o al tocarlo.
adelantaFotos(cartaViva().filter((p) => p.categoria === CATEGORIAS[0].id).slice(0, 8).map((p) => p.id), TALLAS)

const lugarDe = (c: Categoria) => CATEGORIAS.findIndex((x) => x.id === c)

function Pestanas({ valor, alCambiar, cuenta, idPanel }: { valor: Categoria; alCambiar: (c: Categoria) => void; cuenta: (c: Categoria) => number; idPanel: string }) {
  const tecla = (e: KeyboardEvent) => {
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    const i = CATEGORIAS.findIndex((c) => c.id === valor)
    const sig = CATEGORIAS[(i + paso + CATEGORIAS.length) % CATEGORIAS.length]
    alCambiar(sig.id)
    document.getElementById(`${idPanel}-${sig.id}`)?.focus()
  }
  return (
    // El marco recibe la entrada de la pantalla; la tira de adentro se queda con su desvanecido ligado al desplazamiento.
    <div>
      <div role="tablist" aria-label="Categorías de la carta" className="a-pestanas a-desliza-x" onKeyDown={tecla}>
        {CATEGORIAS.map((c) => {
          const n = cuenta(c.id)
          const aqui = c.id === valor
          return (
            <button key={c.id} id={`${idPanel}-${c.id}`} type="button" role="tab" aria-selected={aqui} aria-controls={idPanel} tabIndex={aqui ? 0 : -1} className="a-pestana" data-categoria={c.id} onClick={() => alCambiar(c.id)}>
              {c.nombre}
              {n > 0 && (
                <span key={n} className={cx('a-brinca grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums', aqui ? 'bg-papel text-tinta' : 'bg-tinta text-papel')}>
                  <span className="sr-only">, </span>
                  {n}
                  <span className="sr-only"> por enviar</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** El control de una ficha de donde sale la gota: la seña «+», la tecla «+» del contador, o la ficha entera. */
function origenDe(ficha: Element | null | undefined) {
  if (!ficha) return null
  return ficha.querySelector('[data-mas]') ?? ficha.querySelectorAll('.a-contador-tecla')[1] ?? ficha
}

/**
 * Adónde llega la gota. En pantalla ancha: el borde izquierdo de la comanda, a la altura de la línea que la recibe (o
 * de la entrada de la lista si aún no existe), sin salirse de lo que se ve de ella. En el teléfono y la tableta: la
 * cuenta de la píldora «Ver comanda», que es un botón de vidrio: el motor las funde al tocarse (aunque la píldora
 * todavía esté entrando: la gota la sigue). Con el menú de la comanda abierto no hay vuelo.
 */
function destinoDe(lineas: readonly Linea[], platillo: string): Destino | null {
  if (!window.matchMedia('(min-width: 1024px)').matches) {
    const pildora = document.querySelector<HTMLElement>('.a-carrito:not([data-oculto]) .a-carrito-pildora:not([aria-expanded="true"])')
    const cuenta = pildora?.querySelector<HTMLElement>('.a-carrito-cuenta')
    if (!pildora || !cuenta) return null
    const r = cuenta.getBoundingClientRect()
    return { modo: 'centro', x: r.left + r.width / 2, y: r.top + r.height / 2, cuerpo: pildora, absorbe: [{ el: cuenta, escala: 1.14 }] }
  }
  const lista = document.querySelector<HTMLElement>('[data-lista-comanda]')
  const cuerpo = lista?.closest<HTMLElement>('.a-cristal') ?? null
  if (!lista || !cuerpo) return null
  const c = cuerpo.getBoundingClientRect()
  const v = lista.getBoundingClientRect()
  const nueva = [...lineas].reverse().find((l) => l.platillo === platillo && !l.enviada)
  const linea = nueva ? document.querySelector<HTMLElement>(`[data-linea="${nueva.id}"]`) : null
  if (!linea) return { modo: 'borde', x: c.left, y: v.top + 40, cuerpo }
  const r = linea.getBoundingClientRect()
  // Si la línea queda fuera de lo que se ve de la lista, al llegar la gota (o sin gota, al aparecer) la lista se
  // desliza hasta ella. Si el contenedor todavía crece con su resorte (ui/estirar.ts), espera a que termine: antes
  // la lista no tiene a dónde deslizarse y se quedaba corta.
  const muestra = () => {
    const desliza = () => {
      if (!linea.isConnected) return
      const a = linea.getBoundingClientRect()
      const d = a.bottom + 12 - lista.getBoundingClientRect().bottom
      const u = a.top - 12 - lista.getBoundingClientRect().top
      if (d > 0 || u < 0) lista.scrollBy({ top: d > 0 ? d : u, behavior: seMueve() ? 'smooth' : 'auto' })
    }
    const crece = lista.firstElementChild?.getAnimations() ?? []
    if (crece.length) Promise.all(crece.map((a) => a.finished)).then(desliza, desliza)
    else desliza()
  }
  return { modo: 'borde', x: c.left, y: Math.min(v.bottom - 22, Math.max(v.top + 22, r.top + Math.min(r.height / 2, 28))), cuerpo, alLlegar: muestra }
}

function Ficha({
  p,
  i,
  cantidad,
  alAgregar,
  alCambiar,
  alAgregarCon,
}: {
  p: Platillo
  i: number
  cantidad: number
  alAgregar: (origen: Element | null) => void
  alCambiar: (n: number, origen: Element | null) => void
  alAgregarCon: AlAgregarOpciones
}) {
  const ficha = useRef<HTMLElement>(null)
  const construye = useConstruye()
  // Sin foto (el negocio no las usa, o el platillo no tiene) la tarjeta es la de siempre, con el color de su sección.
  const foto = useModoFoto(p.id)
  // De dónde sale la gota: la seña «+» o la tecla «+» del contador.
  const origen = () => origenDe(ficha.current)
  // Al bajar a cero el contador se desmonta: el foco pasa al toque de la ficha en vez de caer en <body>.
  // Lo que no se puede pedir sin decir algo (el peso, la guarnición) abre «Personalizar» en vez de agregarse.
  const pide = pideElegir(p)
  const abrir = () => ficha.current?.querySelector<HTMLElement>('[data-personaliza]')?.click()
  const cambiar = (n: number) => {
    if (pide && n > cantidad) return abrir()
    if (n <= 0 && ficha.current?.contains(document.activeElement)) ficha.current.querySelector<HTMLElement>('.a-platillo-toque')?.focus({ preventScroll: true })
    alCambiar(n, origen())
  }
  return (
    <li className="a-hueco" data-foto={foto} data-construye={construye ? '' : undefined} style={vars({ '--i': i })}>
      <article ref={ficha} data-ficha={p.id} className="a-cristal a-entra a-platillo flex min-h-[10.75rem] flex-col p-4" data-talla="ficha" data-categoria={p.categoria} data-tiene={cantidad > 0 ? '' : undefined} data-agotado={p.agotado ? '' : undefined}>
        {foto ? <PlatilloFoto id={p.id} modo={foto} tallas={TALLAS} /> : <SombraSinFoto />}
        {/* Las marcas son meta en texto, no fichas de color: lo que manda en la ficha es el nombre. */}
        {p.marcas && (
          <p className="mb-2 flex flex-wrap items-baseline gap-x-2.5 text-[0.75rem] leading-tight font-medium text-suave">
            <span>{p.marcas.map((m) => MARCAS[m]).join(' · ')}</span>
          </p>
        )}
        <h3 className="text-[0.9375rem] leading-snug font-medium text-pretty">
          {/* Agotado: el botón sigue ahí (`aria-disabled`, con foco) y dice por qué; tocarlo no agrega nada. */}
          <button type="button" aria-disabled={p.agotado || undefined} onClick={() => !p.agotado && (pide ? abrir() : alAgregar(origen()))} data-sonido="ninguno" className="a-platillo-toque cursor-pointer rounded-ficha text-left after:absolute after:inset-0 after:rounded-[inherit] aria-disabled:cursor-not-allowed">
            <span className="sr-only">{pide ? 'Elegir ' : 'Agregar '}</span>
            {p.nombre}
            {p.agotado && <span className="sr-only">. Agotado: no se puede pedir hasta que cocina lo reponga</span>}
          </button>
        </h3>
        <p className="a-etiqueta mt-1 text-pretty">{p.nota}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <p data-precio className="text-[1.25rem] leading-none font-light tracking-[-0.02em] tabular-nums">
            {enDinero(p.precio)}
            {/* Si no cabe junto al precio baja entera: «$1,180» y «/ kg», nunca la «/» sola. */}
            {p.peso && (
              <>
                {' '}
                <span data-unidad className="text-[0.8125rem] font-normal tracking-normal whitespace-nowrap text-suave">{porCuanto(p).trim()}</span>
              </>
            )}
          </p>
          {/* Encima del toque de la ficha, pero sin tapar: sólo los controles de verdad reciben el dedo; tocar la seña «+» (o el hueco entre botones) es tocar la ficha. */}
          <div className="pointer-events-none relative z-10 flex items-center gap-1.5">
            {seElige(p) && !p.agotado && <PersonalizarAqui p={p} alAgregar={alAgregarCon} />}
            {cantidad > 0 ? (
              <Contador etiqueta={p.nombre} valor={cantidad} alCambiar={cambiar} quita sonido="ninguno" className="pointer-events-auto" />
            ) : (
              // Donde estaba la seña «+» queda la palabra: la ficha dice que no hay con el material apagado, sin color ni luz.
              <span key={p.agotado ? 'agotado' : 'mas'} className="a-cambia pointer-events-none">
                {p.agotado ? (
                  <span data-agotado-palabra className="text-[0.875rem] font-semibold text-tinta">
                    Agotado
                  </span>
                ) : (
                  // Sólo es la seña: el toque es toda la ficha.
                  <span aria-hidden data-mas className="a-redondo" data-tono="tinta">
                    <Ico icon={Add01Icon} size={18} />
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
      </article>
    </li>
  )
}

// ─── Personalizar ───────────────────────────────────────────────────────────

type AlAgregarOpciones = (p: Platillo, opciones: Opciones, cantidad: number, nota?: string, como?: Como) => void

/** Cantidad y «Agregar · $»: el pie del desplegable. */
function PieEleccion({ p, e, alAgregar, alCerrar }: { p: Platillo; e: Eleccion; alAgregar: AlAgregarOpciones; alCerrar: () => void }) {
  return (
    <>
      <Contador talla="grande" etiqueta="Cantidad" valor={e.cantidad} min={1} max={20} alCambiar={e.setCantidad} className="mr-auto" />
      <BotonElegido
        e={e}
        icono={ArrowRight01Icon}
        onClick={() => {
          alAgregar(p, e.opciones, e.cantidad, e.nota.trim() || undefined, e.como)
          alCerrar()
        }}
      >
        Agregar <span className="tabular-nums">{enDinero(e.importe)}</span>
      </BotonElegido>
    </>
  )
}

/**
 * «Personalizar» se despliega desde su propio botón en la ficha (el `GlassPopover` del kit: el botón se vuelve la
 * tarjeta y al cerrar vuelve a ser el botón), en cualquier ancho: en el teléfono era una hoja genérica que subía
 * desde abajo (ronda 4). Cada vez que se abre, empieza de cero.
 */
function PersonalizarAqui({ p, alAgregar }: { p: Platillo; alAgregar: AlAgregarOpciones }) {
  const [abierto, setAbierto] = useState(false)
  const [vez, setVez] = useState(0)
  return (
    <Desplegable
      open={abierto}
      onOpenChange={(a) => {
        if (a) setVez((v) => v + 1)
        setAbierto(a)
      }}
    >
      <DesplegableBoton redondo talla="chico" className="pointer-events-auto" data-personaliza="" aria-label={`Personalizar ${p.nombre}`}>
        <Ico icon={SlidersHorizontalIcon} size={17} />
      </DesplegableBoton>
      <DesplegableCaja sobre="edge" align="end" className="a-personalizar" style={vars({ '--a-ancho': '23rem' })}>
        <CajaEleccion key={vez} p={p} alAgregar={alAgregar} alCerrar={() => setAbierto(false)} />
      </DesplegableCaja>
    </Desplegable>
  )
}

function CajaEleccion({ p, alAgregar, alCerrar }: { p: Platillo; alAgregar: AlAgregarOpciones; alCerrar: () => void }) {
  const e = useEleccion(p)
  const foto = useModoFoto(p.id)
  return (
    <>
      <div className={cx('px-1', foto && 'a-ficha-cabeza')}>
        {foto && <PlatilloFoto id={p.id} modo={foto} tallas="12rem" />}
        <DesplegableTitulo>{p.nombre}</DesplegableTitulo>
        <DesplegableNota className="mt-1">{p.nota}</DesplegableNota>
      </div>
      <div className="a-desplegable-cuerpo a-desliza px-1">
        <Grupos p={p} e={e} />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3 border-t border-raya pt-4">
        <PieEleccion p={p} e={e} alAgregar={alAgregar} alCerrar={alCerrar} />
      </div>
    </>
  )
}

// ─── La comanda ─────────────────────────────────────────────────────────────

/** Abrir una línea de la comanda (ui/comanda/hoja-linea.tsx): la hoja vive en la pantalla, no en cada línea. */
const AbrirLinea = createContext<(l: Linea) => void>(() => {})

/**
 * Antes de quitar una línea, si el foco estaba en ella, se lo pasa a un lugar lógico: la tecla de la línea que le
 * sigue, o la anterior, o el encabezado de la comanda si se queda vacía. Así nunca cae en <body>.
 */
function adonde(linea: HTMLElement | null) {
  if (!linea?.contains(document.activeElement)) return
  const todas = [...(linea.closest('[data-lista-comanda]')?.querySelectorAll<HTMLElement>('.a-linea:not([data-fantasma])') ?? [])]
  const i = todas.indexOf(linea)
  const vecina = todas[i + 1] ?? todas[i - 1]
  const destino = vecina?.querySelector<HTMLElement>('.a-contador-tecla') ?? document.querySelector<HTMLElement>('[data-comanda-titulo]')
  destino?.focus({ preventScroll: false })
}

/**
 * Bajar a cero quita la línea. Si llevaba opciones o nota (trabajo que se pierde), el aviso trae «Deshacer» y la
 * regresa tal cual, en su lugar; una línea sencilla se quita sin más, como todos los días.
 */
function quitarLinea(mesa: number, l: Linea) {
  const en = lineasDe(sesion(), mesa).findIndex((x) => x.id === l.id)
  cambiarCantidad(mesa, l.id, 0)
  const lleva = resumenDe(l)
  if (!lleva) return
  avisar(conElDescuento({ titulo: `Se quitó ${platilloDe(l.platillo).nombre}`, detalle: lleva, accion: { texto: 'Deshacer', alHacer: () => void regresarLinea(mesa, l, en) } }))
}

/** Lo que «va después» no sale con el botón (si sólo queda eso, sale todo): la píldora y el botón restan lo mismo. */
function esperanDe(nuevas: readonly Linea[]) {
  return nuevas.length > 0 && nuevas.every((l) => l.despues) ? 0 : totalDe(nuevas.filter((l) => l.despues))
}

function LineaComanda({ l, mesa, marca, hecha }: { l: Linea; mesa: number; marca: boolean; hecha?: boolean }) {
  const p = platilloDe(l.platillo)
  const resumen = resumenDe(l)
  const li = useRef<HTMLLIElement>(null)
  const abrir = useContext(AbrirLinea)
  const de = l.enviada ? undefined : deQuienes(mesa).get(l.id)
  // Cocina lo agotó cuando ya estaba en la comanda, sin enviar: no puede salir.
  const agotado = !l.enviada && !!p.agotado
  const cambiar = (n: number) => {
    if (n <= 0) {
      adonde(li.current)
      momento('quitar', { desde: li.current })
      return quitarLinea(mesa, l)
    }
    cambiarCantidad(mesa, l.id, n)
  }
  return (
    // Con el color por categoría, la línea va en el grupo de su sección (categorias.css).
    <li ref={li} data-e={l.id} data-linea={l.id} data-agotada={agotado ? '' : undefined} data-categoria={marca ? p.categoria : undefined} className={cx('grid grid-cols-[auto_1fr_auto] items-start gap-x-3 py-3', !l.enviada && 'a-linea', marca && 'a-linea-cat')}>
      {l.enviada ? (
        <span className="mt-px min-w-6 text-[0.875rem] font-medium text-suave tabular-nums">{l.cantidad} ×</span>
      ) : (
        <Contador etiqueta={p.nombre} valor={l.cantidad} alCambiar={cambiar} quita />
      )}
      <span className={cx('min-w-0', !l.enviada && 'pt-1.5')}>
        {/* La línea se abre: por enviar se edita o se deja para después; ya en cocina se cancela o se vuelve cortesía. */}
        <button type="button" className="a-linea-abre" aria-haspopup="dialog" onClick={() => abrir(l)}>
          <span className={cx('block text-[0.875rem] leading-snug text-pretty', l.enviada ? 'text-suave' : 'font-medium')}>
            {de && (
              <span className="a-linea-de">
                <DeQuienes gente={de} talla={22} />
              </span>
            )}
            {p.nombre}
            {/* Cocina ya la tachó: la mesera lo ve en su comanda. */}
            {hecha && (
              <span className="a-cambia ml-1.5 inline-flex translate-y-[2px] text-bien">
                <Ico icon={Tick02Icon} size={14} stroke={2} />
                <span className="sr-only">, lista en cocina</span>
              </span>
            )}
          </span>
          {resumen && <span className="a-etiqueta mt-0.5 block text-pretty">{resumen}</span>}
          <span className="sr-only">. {l.enviada ? 'Cancelar o hacer cortesía' : 'Editar'}</span>
        </button>
        {l.despues && (
          <Estado tono="neutro" className="a-cambia mt-1">
            Va después
          </Estado>
        )}
        {agotado && (
          <Estado tono="mal" className="a-cambia mt-1">
            {hayDinero(sesion(), mesa) ? YA_COBRADO : 'Se agotó: quítalo'}
          </Estado>
        )}
      </span>
      <span className={cx('text-[0.875rem] tabular-nums', l.enviada ? 'text-suave' : 'pt-1.5 font-medium')}>{l.cortesia ? 'Cortesía' : enDinero(importeDe(l))}</span>
    </li>
  )
}

const ordenCategoria = (l: Linea) => CATEGORIAS.findIndex((c) => c.id === platilloDe(l.platillo).categoria)

/**
 * Las líneas de la comanda. Con el color por categoría se ordenan como la carta (entradas, brasa, mar…) y se
 * agrupan con un encabezado discreto; sin él, quedan en el orden en que se pidieron.
 */
function Lineas({ lineas, mesa, color, antes, hechas }: { lineas: readonly Linea[]; mesa: number; color: boolean; antes?: ReactNode; hechas?: ReadonlySet<string> }) {
  const grupos = useMemo(() => {
    if (!color) return []
    const orden = [...lineas].sort((a, b) => ordenCategoria(a) - ordenCategoria(b))
    return CATEGORIAS.map((c) => ({ ...c, lineas: orden.filter((l) => platilloDe(l.platillo).categoria === c.id) })).filter((g) => g.lineas.length > 0)
  }, [lineas, color])
  const ul = useRef<HTMLUListElement>(null)
  // Con el color, las líneas se agrupan (el ul de cada grupo estira las suyas); aquí se acomodan los grupos.
  const estira = useEstirar(ul, color ? `${antes ? 'p,' : ''}${grupos.map((g) => g.id).join()}` : `${antes ? 'p,' : ''}${lineas.map(claveLinea).join()}`, { base: color ? 'grupos' : 'plana' })
  return (
    <ul ref={ul} {...estira} className="divide-y divide-raya">
      {antes}
      {color
        ? grupos.map((g) => <Grupo key={g.id} g={g} mesa={mesa} hechas={hechas} />)
        : lineas.map((l) => <LineaComanda key={l.id} l={l} mesa={mesa} marca={false} hecha={hechas?.has(l.id)} />)}
    </ul>
  )
}

/** Lo que cambia la altura o el lugar de una línea (no su cantidad). */
const claveLinea = (l: Linea) => `${l.id}:${l.enviada ? 'e' : 'n'}:${resumenDe(l)}:${l.despues ? 'd' : ''}${!l.enviada && platilloDe(l.platillo).agotado ? 'a' : ''}`

function Grupo({ g, mesa, hechas }: { g: { id: Categoria; nombre: string; lineas: Linea[] }; mesa: number; hechas?: ReadonlySet<string> }) {
  const ul = useRef<HTMLUListElement>(null)
  const estira = useEstirar(ul, g.lineas.map(claveLinea).join())
  return (
    <li data-e={g.id} data-categoria={g.id} className="a-grupo">
      <p className="a-grupo-cab a-etiqueta">{g.nombre}</p>
      <ul ref={ul} {...estira} className="divide-y divide-raya">
        {g.lineas.map((l) => (
          <LineaComanda key={l.id} l={l} mesa={mesa} marca hecha={hechas?.has(l.id)} />
        ))}
      </ul>
    </li>
  )
}

/** Las piezas de una ronda de una mesa de ejemplo que no trae sus líneas: lo que cocina tiene, tal como lo lee. */
function PiezasDeRonda({ c }: { c: ComandaCocina }) {
  return (
    <ul className="divide-y divide-raya">
      {c.piezas.map((p) => (
        <li key={p.id} className="grid grid-cols-[auto_1fr] items-start gap-x-3 py-3">
          <span className="mt-px min-w-6 text-[0.875rem] font-medium text-suave tabular-nums">{p.cantidad} ×</span>
          <span className="min-w-0">
            <span className="block text-[0.875rem] leading-snug text-suave text-pretty">
              {nombreDePieza(p)}
              {p.hecha && (
                <span className="a-cambia ml-1.5 inline-flex translate-y-[2px] text-bien">
                  <Ico icon={Tick02Icon} size={14} stroke={2} />
                  <span className="sr-only">, lista en cocina</span>
                </span>
              )}
            </span>
            {p.detalle && <span className="a-etiqueta mt-0.5 block text-pretty">{p.detalle}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Una ronda de la comanda. Abierta (sin `c`) es «Por enviar»: se le agregan y quitan platillos. Al mandarla es LA
 * MISMA pieza (su id ya era el de la ronda): su rótulo se vuelve el recorrido a cocina y sus líneas se quedan donde
 * están. Mientras cocina trabaja, el recorrido avanza y cada platillo tachado se marca; al servirla, se va a «Servido».
 */
function Ronda({ id, c, lineas, mesa, color, raya, espera }: { id: string; c?: ComandaCocina; lineas: readonly Linea[]; mesa: number; color: boolean; raya: boolean; espera?: number }) {
  const caja = useRef<HTMLDivElement>(null)
  const estira = useEstirar(caja, c ? `${faseDeComanda(c)}${c.envio?.intento ?? ''}${c.yaEstaba ? 'y' : ''}` : 'abierta')
  // Las líneas que cocina ya tachó. Una que preparan dos estaciones, cuando acaban las dos.
  const hechas = useMemo(() => {
    const de = (cuales: readonly Pieza[]) => (c ? cuales.map((p) => lineaDePieza(c, p)) : [])
    const falta = new Set(de(c?.piezas.filter((p) => !p.hecha && p.cantidad > 0) ?? []))
    return new Set(de(c?.piezas.filter((p) => p.hecha) ?? []).filter((l) => !falta.has(l)))
  }, [c])
  // Si no llegó, su cabecera queda a la vista con «Reintentar» (es de lo que quien la mandó acaba de hacer). Que
  // cocina termine otra ronda no mueve la lista: eso lo dicen su momento y, si no se ve, un aviso (cocina-avisa.ts).
  const fallo = !!c && faseDeComanda(c) === 'fallo'
  useEffect(() => {
    if (!fallo) return
    // Después de que la lista termine de acomodarse (ui/estirar.ts).
    const t = window.setTimeout(() => mostrarRonda(id), seMueve() ? 360 : 0)
    return () => window.clearTimeout(t)
  }, [fallo, id])
  return (
    <div ref={caja} {...estira} data-e={id} data-bloque={id} className={cx(raya && 'mt-3 border-t border-raya pt-4')}>
      {c ? (
        <div data-e="ronda" className="pt-0.5 pb-1.5">
          <RondaCocina c={c} espera={espera} />
        </div>
      ) : (
        <p data-e="abierta" data-porenviar="" className="a-etiqueta">
          {lineas.some((l) => (MOTOR ? l.aparte : delPortal(mesa).has(l.id))) ? 'Lo pidió la mesa' : 'Por enviar'}
        </p>
      )}
      <div data-e="lineas">{lineas.length > 0 ? <Lineas lineas={lineas} mesa={mesa} color={color} hechas={hechas} /> : c && <PiezasDeRonda c={c} />}</div>
    </div>
  )
}

/** Cuánto se queda el botón diciendo «Llegó a cocina» antes de volver a su reposo (ms). */
const DICE_LLEGO = 2400

/**
 * Mide cuánto aire le queda a la comanda: dónde empieza la retícula (para que a scrollY=0 todo quepa entre lo
 * de arriba y la barra flotante) y cuánto ocupa la barra desde el borde de abajo, más una holgura (con la barra de
 * lado, sólo el margen). Las deja en
 * `--comanda-y` y `--comanda-barra` (las lee partes/cobro.css). No cambia nada de la barra: sólo la lee.
 */
function useEspacioComanda(rejilla: RefObject<HTMLElement | null>) {
  const { forma } = useNav()
  useLayoutEffect(() => {
    const el = rejilla.current
    if (!el) return
    const mide = () => {
      const barra = document.querySelector('nav.a-barra-flotante')?.getBoundingClientRect()
      // La comanda empieza donde empieza la retícula, más su margen de arriba (la retícula no es sticky; la comanda sí).
      const arriba = parseFloat(getComputedStyle(el).paddingTop) || 0
      el.style.setProperty('--comanda-y', `${Math.round(el.getBoundingClientRect().top + window.scrollY + arriba)}px`)
      // Con la barra de lado no hay nada abajo: la comanda baja hasta el margen de la pantalla.
      el.style.setProperty('--comanda-barra', barra ? `${Math.round(window.innerHeight - barra.top + 16)}px` : '20px')
    }
    mide()
    const ro = new ResizeObserver(mide)
    ro.observe(document.body)
    if (el.previousElementSibling) ro.observe(el.previousElementSibling)
    window.addEventListener('resize', mide)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', mide)
    }
  }, [rejilla, forma])
}

/** Las cifras que muestra la comanda: cambian cuando la gota cae, con la línea que trae (sin gota, al momento). */
type Cifras = { piezas: number; porEnviar: number; total: number; totalNuevas: number }

/**
 * El cuerpo de la comanda: título, líneas (las de cocina y las por enviar), totales y acciones. El mismo en la
 * tarjeta de la pantalla ancha y en el menú líquido que sale de la píldora en el teléfono y la tableta.
 */
function Comanda({ mesa, cifras, enMenu, espera, alEnviar }: { mesa: Mesa; cifras: Cifras; enMenu?: boolean; espera?: { id: string; ms: number } | null; alEnviar: (e: MouseEvent<HTMLElement>) => void }) {
  const s = useSesion()
  const { colorCategoria } = usePrefs()
  const persona = usePersona()
  const cobra = !persona || puede(persona.rol, 'cobrar')
  const lineas = lineasDe(s, mesa.n)
  const nuevas = lineas.filter((l) => !l.enviada)
  // Las rondas que siguen con cocina (van en camino, se cocinan o esperan en el pase), de la más vieja a la más nueva.
  const rondas = rondasDe(s, mesa.n)
  const vivas = new Set(rondas.map((c) => c.id))
  const faltan = faltanPorServir(s, mesa.n)
  const servidas = lineas.filter((l) => l.enviada && !(l.ronda && vivas.has(l.ronda)))
  const abierta = rondaAbierta(s, mesa.n)
  const total = cuentaDe(s, mesa.n)
  const previo = s.previo[mesa.n] ?? 0
  const cuerpo = useRef<HTMLDivElement>(null)
  const vacia = lineas.length === 0 && previo === 0 && rondas.length === 0
  const hayServido = servidas.length > 0 || previo > 0
  const sinNuevas = nuevas.length === 0 && !vacia
  const estiraCuerpo = useEstirar(cuerpo, `${vacia ? 'v' : ''}${hayServido ? 's' : ''}${rondas.map((c) => `${c.id}${faseDeComanda(c)}${c.envio?.intento ?? ''}`).join()}${nuevas.length > 0 ? abierta : ''}${sinNuevas ? 'l' : ''}`)

  // El botón de enviar sigue a la última ronda que salió de aquí: va en camino, llegó hace un momento o no llegó.
  const ultima = [...rondas].reverse().find((c) => c.propia)
  const faseUltima = ultima && faseDeComanda(ultima)
  const [ahora, setAhora] = useState(() => Date.now())
  const llegoHace = ultima?.supo !== undefined ? ahora - ultima.supo : Infinity
  useEffect(() => {
    if (ultima?.supo === undefined) return
    setAhora(Date.now())
    const t = window.setTimeout(() => setAhora(Date.now()), Math.max(0, ultima.supo + DICE_LLEGO - Date.now()) + 30)
    return () => window.clearTimeout(t)
  }, [ultima?.id, ultima?.supo])
  // Lo que sale ahora: lo nuevo que no «va después» (si sólo queda eso, es su momento). Nada sale con un agotado.
  const salen = porSalir(lineas)
  const soloDespues = nuevas.length > 0 && nuevas.every((l) => l.despues)
  const esperan = esperanDe(nuevas)
  const hayAgotado = salen.some((l) => platilloDe(l.platillo).agotado)
  // Cierra la comanda si está plegada en su píldora (teléfono): lo que se resuelve queda detrás.
  const plegar = () => document.querySelector<HTMLElement>('.a-carrito-pildora[aria-expanded="true"]')?.click()
  const aLaVista = (el: HTMLElement | null | undefined) => {
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'center', behavior: seMueve() ? 'smooth' : 'auto' })
  }
  // «Quita lo agotado»: el foco va al quitar de la primera línea agotada.
  const irAlAgotado = () => {
    const linea = document.querySelector<HTMLElement>('[data-agotada]')
    aLaVista(linea?.querySelector<HTMLElement>('.a-contador-tecla') ?? linea?.querySelector<HTMLElement>('.a-linea-abre'))
  }
  // «Agrega un platillo»: el foco va al primer platillo de la carta que sí se puede pedir.
  const irAUnPlatillo = () => {
    plegar()
    aLaVista(document.querySelector<HTMLElement>('[data-ficha]:not([data-agotado]) .a-platillo-toque'))
  }
  const boton =
    nuevas.length > 0
      ? hayAgotado
        ? { clave: 'agotado', icono: Alert02Icon, falta: irAlAgotado, dice: <>Quita lo agotado para enviar</> }
        : {
            clave: soloDespues ? 'despues' : 'enviar',
            icono: ChefHatIcon,
            alHacer: alEnviar,
            dice: (
              <>
                {soloDespues ? 'Enviar lo que iba después' : 'Enviar a cocina'}
                {cifras.porEnviar > 0 && <span className="font-normal tabular-nums opacity-80"> · {enDinero(Math.max(0, cifras.totalNuevas - esperan))}</span>}
              </>
            ),
          }
      : faseUltima === 'fallo'
        ? {
            clave: 'reintentar',
            icono: Refresh01Icon,
            alHacer: (e: MouseEvent<HTMLElement>) => {
              momento('enviar', { desde: e.currentTarget })
              reintentarEnvio(ultima!.id)
            },
            dice: <>Reintentar envío</>,
          }
        : faseUltima === 'enviando'
          ? { clave: 'enviando', icono: ChefHatIcon, cargando: true, dice: <>Enviando a cocina…</> }
          : llegoHace < DICE_LLEGO
            ? { clave: 'llego', icono: Tick02Icon, quieto: true, dice: <>Llegó a cocina</> }
            : {
              clave: 'reposo',
              icono: ChefHatIcon,
              falta: irAUnPlatillo,
              dice: (
                <>
                  Enviar a cocina<span className="sr-only">: agrega un platillo para enviar</span>
                </>
              ),
            }
  const partido = desgloseDe(cifras.total, ivaDe(s, mesa.n))
  const vestido = {
    icono: boton.icono,
    cargando: boton.cargando,
    disabled: boton.quieto,
    // Falta algo que la mesera puede resolver: sigue enfocable y al tocarlo la lleva a donde se resuelve.
    'aria-disabled': boton.falta ? true : undefined,
    onClick: boton.alHacer ?? boton.falta,
    'data-sonido': 'ninguno',
    // La guía (data/guias.ts) señala este botón, no también «Pedir la cuenta».
    'data-guia': 'enviar',
    className: 'w-full',
    children: (
      <span key={boton.clave} className="a-cambia">
        {boton.dice}
      </span>
    ),
  }
  const titulo = (
    <>
      Comanda
      {enMenu && <span className="sr-only">, {mesaEnFrase(mesa.n)}</span>}
    </>
  )
  return (
    <>
      <div data-asa={enMenu ? '' : undefined} className="flex items-center justify-between gap-3">
        {enMenu ? (
          <DesplegableTitulo data-comanda-titulo="" tabIndex={-1} className="a-comanda-titulo rounded-control outline-offset-4">
            {titulo}
          </DesplegableTitulo>
        ) : (
          <h2 id="comanda" data-comanda-titulo="" tabIndex={-1} className="a-comanda-titulo scroll-mt-9 rounded-control outline-offset-4 sm:scroll-mt-10">
            {titulo}
          </h2>
        )}
        {lineas.length > 0 && (
          <p className={cx('text-[0.9375rem] text-suave', faltan > 0 && 'text-right leading-tight')}>
            {enMenu && <span>{nombreDeMesa(mesa.n)} · </span>}
            <span key={cifras.piezas} className="a-brinca inline-block font-medium text-tinta tabular-nums">
              {cifras.piezas}
            </span>{' '}
            {cifras.piezas === 1 ? 'pieza' : 'piezas'}
            {faltan > 0 && <span className="block text-[0.8125rem]"> <span key={faltan} className="a-cambia">{`${faltan === 1 ? 'Falta' : 'Faltan'} ${faltan} por servir`}</span></span>}
          </p>
        )}
      </div>

      <p className="sr-only" role="status">
        {cifras.porEnviar > 0 ? `${piezas(cifras.porEnviar)} por enviar. Total de la mesa ${mxn(cifras.total)}.` : ''}
      </p>

      <div data-lista-comanda className="a-desliza -mx-1 mt-3 min-h-0 flex-1 px-1">
        {/* Un solo contenedor que se estira: las secciones entran, salen y se deslizan en vez de saltar (ui/estirar.ts). */}
        <div ref={cuerpo} {...estiraCuerpo}>
          {vacia && (
            <div data-e="vacia" className="a-comanda-vacia grid place-items-center py-10 text-center">
              <span aria-hidden className="grid size-12 place-items-center rounded-full bg-hundido text-suave">
                <Ico icon={ChefHatIcon} size={22} />
              </span>
              <p className="mt-4 text-[0.9375rem] font-medium">La comanda está vacía</p>
              <p className="a-etiqueta mt-1">Toca un platillo para agregarlo.</p>
            </div>
          )}
          {hayServido && (
            <div data-e="servido">
              <p className="a-etiqueta pt-1">Servido</p>
              <Lineas
                lineas={servidas}
                mesa={mesa.n}
                color={colorCategoria}
                antes={
                  previo > 0 && (
                    <li data-e="previo" className="flex items-baseline justify-between gap-3 py-3 text-[0.875rem] text-suave">
                      <span>Rondas anteriores</span>
                      <span className="tabular-nums">{enDinero(previo)}</span>
                    </li>
                  )
                }
              />
            </div>
          )}
          {rondas.map((c, k) => (
            <Ronda key={c.id} id={c.id} c={c} lineas={lineas.filter((l) => l.ronda === c.id)} mesa={mesa.n} color={colorCategoria} raya={hayServido || k > 0} espera={espera?.id === c.id ? espera.ms : 0} />
          ))}
          {nuevas.length > 0 && <Ronda key={abierta} id={abierta} lineas={nuevas} mesa={mesa.n} color={colorCategoria} raya={hayServido || rondas.length > 0} />}
          {sinNuevas && (
            <p data-e="listo" className="a-etiqueta mt-2 border-t border-raya pt-4 text-pretty">
              Agrega platillos para la siguiente ronda.
            </p>
          )}
        </div>
      </div>

      <dl className="a-comanda-pie mt-4 grid gap-1.5 border-t border-raya pt-4 text-[0.8125rem]">
        {partido && (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-suave">Subtotal</dt>
              <dd className="tabular-nums">{mxn(partido.subtotal)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-suave">{nombreDelIva(partido.ivaPuntos)}</dt>
              <dd className="tabular-nums">{mxn(partido.iva)}</dd>
            </div>
          </>
        )}
        <div className="mt-1 flex items-end justify-between gap-3">
          <dt className="pb-1 text-[0.9375rem] font-medium">Total</dt>
          <dd>
            <Cifra key={mesa.n} valor={cifras.total} decimales={2} prefijo="$" lectura={mxn(cifras.total)} ya className="a-comanda-total text-[2.5rem]" />
          </dd>
        </div>
      </dl>

      <div className="a-comanda-acciones mt-5 grid gap-2.5">
        {/* Sobre la tarjeta, el botón líquido; dentro del menú (que ya es vidrio y no se fotografía), el sólido. */}
        {enMenu ? <Boton {...vestido} /> : <BotonLiquido {...vestido} />}
        {esperaCobro(estadoVisual(mesa)) ? (
          cobra ? (
            <BotonEnlace a="cobrar" tono="acento" antes={Invoice01Icon}>
              Cobrar la mesa
            </BotonEnlace>
          ) : (
            <p className="a-etiqueta py-2 text-center">La cobra la caja.</p>
          )
        ) : esDeLlevar(mesa.n) ? (
          cobra ? (
            <Boton tono="fantasma" antes={CreditCardIcon} disabled={total === 0} onClick={(e) => navegar('cobrar', e.currentTarget)}>
              Cobrar
            </Boton>
          ) : (
            <p className="a-etiqueta py-2 text-center">La cobra la caja.</p>
          )
        ) : (
          <Boton
            tono="fantasma"
            antes={Invoice01Icon}
            disabled={total === 0}
            onClick={async () => {
              const antes = mesa
              const pedida = pedirCuenta(mesa.n)
              // Con el motor se dice cuando ya quedó guardado.
              if (MOTOR) await pedida
              avisar({
                titulo: `${LaMesa(mesa.n)} pidió la cuenta`,
                detalle: mxn(total),
                tono: 'alerta',
                icono: Invoice01Icon,
                accion: {
                  texto: 'Deshacer',
                  alHacer: async () => {
                    const volvio = restaurarMesa(antes, 'cuenta')
                    if ((MOTOR ? await volvio : volvio) !== false) momento('deshacer')
                  },
                },
              })
            }}
          >
            Pedir la cuenta
          </Boton>
        )}
      </div>
    </>
  )
}

/** Lo que el menú se queda abierto después de que cocina contesta «llegó», para alcanzar a leerlo antes de cerrarse. */
const CIERRA_TRAS_LLEGAR = 900

/**
 * La comanda en el teléfono y la tableta (ronda 4): la píldora «Ver comanda» sobre la barra es el botón de un menú
 * líquido (`Desplegable`, el `GlassPopover` del kit: el botón se vuelve la tarjeta y al cerrar vuelve a ser la
 * píldora). Su cuenta es un botón de vidrio propio (`GlassLayer` con `swell`): el motor funde las gotas en ella
 * cuando llegan, y se hincha cuando se toca la píldora (`trigger`).
 *
 * Con todo enviado, la píldora dice en qué va la ronda con cocina (ronda 5): su sello y pocas palabras. Al enviar
 * desde el menú, el menú espera la respuesta: se cierra cuando cocina dice que llegó, y si no llega se queda abierto
 * con «Reintentar».
 */
function ComandaPildora({ mesa, cifras, llega, alEnviar, vuelve, alAbrir }: { mesa: Mesa; cifras: Cifras; llega: boolean; alEnviar: (e: MouseEvent<HTMLElement>) => string | null; /** Sube cada vez que se cierra la hoja de un platillo que se abrió desde aquí: el menú vuelve a abrirse. */ vuelve: number; alAbrir: (abierto: boolean) => void }) {
  const s = useSesion()
  const { tema, movimiento } = usePrefs()
  const calma = movimiento === 'calma'
  const lineas = lineasDe(s, mesa.n)
  const previo = s.previo[mesa.n] ?? 0
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    alAbrir(abierto)
  }, [abierto])
  // La hoja de un platillo cierra este menú (es un diálogo); al terminar, se vuelve a donde se estaba: la comanda.
  useEffect(() => {
    if (vuelve === 0) return
    const t = window.setTimeout(() => setAbierto(true), seMueve() ? 240 : 0)
    return () => window.clearTimeout(t)
  }, [vuelve])
  const hay = lineas.length > 0 || previo > 0 || !!mesa.cocina
  const oculta = !hay && !llega && !abierto
  const porEnviar = cifras.porEnviar
  const nuevas = lineas.filter((l) => !l.enviada)
  // El menú abre donde está lo que falta por enviar (al final de la lista), no en lo que ya salió a cocina. Se
  // busca la lista unos cuadros: el menú se monta antes de tener su alto (y su contenido, el de la ventana superior).
  useEffect(() => {
    if (!abierto || cifras.porEnviar === 0) return
    const hasta = performance.now() + 500
    let c = 0
    const busca = () => {
      const l = document.querySelector<HTMLElement>('.a-comanda-menu [data-lista-comanda]')
      if (l && l.scrollHeight > l.clientHeight + 1) return void (l.scrollTop = l.scrollHeight)
      if (performance.now() < hasta) c = requestAnimationFrame(busca)
    }
    c = requestAnimationFrame(busca)
    return () => cancelAnimationFrame(c)
    // Sólo al abrir.
  }, [abierto])

  // La ronda que se mandó desde el menú: el menú la espera.
  const [esperada, setEsperada] = useState<string | null>(null)
  const ronda = esperada ? s.cocina.find((c) => c.id === esperada) : undefined
  const faseEsperada = ronda && faseDeComanda(ronda)
  useEffect(() => {
    if (!esperada || !faseEsperada || faseEsperada === 'enviando') return
    // No llegó: el menú se queda, con «Reintentar» a la vista.
    if (faseEsperada === 'fallo') return
    const t = window.setTimeout(
      () => {
        setEsperada(null)
        setAbierto(false)
      },
      seMueve() ? CIERRA_TRAS_LLEGAR : 300,
    )
    return () => window.clearTimeout(t)
  }, [esperada, faseEsperada])
  const enviar = (e: MouseEvent<HTMLElement>) => setEsperada(alEnviar(e))

  // Lo que dice la píldora: lo que falta por enviar manda; si no, en qué va con cocina; si no, la cuenta.
  const cocina = porEnviar > 0 ? undefined : mesa.cocina
  const dice = cocina ? cocinaEnCorto[cocina.fase] : porEnviar > 0 ? 'Ver comanda' : 'Comanda'
  return (
    <div className="a-carrito" data-oculto={oculta ? '' : undefined}>
      <Desplegable
        open={abierto}
        onOpenChange={(v) => {
          setAbierto(v)
          if (!v) setEsperada(null)
        }}
      >
        <DesplegableBoton className="a-carrito-pildora a-flotante" tabIndex={oculta ? -1 : undefined} data-cocina={cocina?.fase}>
          {cocina ? (
            <SelloCocina de={cocina} className="a-carrito-sello" />
          ) : (
            // La cuenta: lo que falta por enviar; con todo servido, una palomita; mientras llega lo primero, un «+».
            <span aria-hidden data-glass-host="" className="a-carrito-cuenta">
              <GlassLayer key={tema} material="clear" tint={0.88} blur={0} swell={!calma} pull={false} pulse={calma ? undefined : porEnviar} trigger=".a-carrito-pildora" />
              <span key={porEnviar > 0 ? porEnviar : hay ? 'listo' : 'nuevo'} className="a-brinca relative z-10 grid place-items-center">
                {porEnviar > 0 ? porEnviar : hay ? <Ico icon={Tick02Icon} size={15} /> : <Ico icon={Add01Icon} size={15} />}
              </span>
            </span>
          )}
          <span key={dice} className="a-cambia first-letter:uppercase">
            {dice}
          </span>
          {/* Con cocina a la vista el importe cede su lugar en el teléfono: lo que urge es saber en qué va. */}
          <span className={cx('font-normal tabular-nums opacity-80', cocina && 'max-sm:hidden')}>· {enDinero(porEnviar > 0 ? Math.max(0, cifras.totalNuevas - esperanDe(nuevas)) : cifras.total)}</span>
          <span className="sr-only">{porEnviar > 0 ? `, ${piezas(porEnviar)} por enviar` : cocina ? `, ${mesaEnFrase(mesa.n)}` : ''}</span>
        </DesplegableBoton>
        <DesplegableCaja sobre="edge" side="top" asa="Cerrar la comanda" className="a-comanda-menu a-velo-denso" style={vars({ '--a-ancho': '26rem' })}>
          <Comanda mesa={mesa} cifras={cifras} enMenu alEnviar={enviar} />
        </DesplegableCaja>
      </Desplegable>
    </div>
  )
}

/** El punto del que sale el recorrido de una ronda (o, antes de mandarla, su rótulo «Por enviar»): ahí cae la gota. */
function origenDeRonda(id: string): Destino | null {
  const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.getClientRects().length > 0)
  const el = visible(`[data-ronda="${id}"] [data-rec-origen]`) ?? visible(`[data-bloque="${id}"] [data-porenviar]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.left + 5, y: r.top + r.height / 2, modo: 'centro' }
}

export default function Orden() {
  const s = useSesion()
  return s.mesas.some((m) => m.n === s.mesa) ? <ConMesa /> : <SinMesas donde="Orden" />
}

function ConMesa() {
  const s = useSesion()
  const { colorCategoria } = usePrefs()
  const { comandaLiquida } = useEfectivo()
  const mesa = s.mesas.find((m) => m.n === s.mesa)!
  const llevar = usePedidoDe(mesa.n)
  const lineas = lineasDe(s, mesa.n)
  const nuevas = lineas.filter((l) => !l.enviada)
  const total = cuentaDe(s, mesa.n)
  // Las cifras de la comanda cambian cuando la gota cae, con la línea que trae (sin gota, al momento).
  const ahora = { piezas: piezasDe(lineas), porEnviar: piezasDe(nuevas), total, totalNuevas: totalDe(nuevas) }
  const cifras = useConLaGota(ahora, `${mesa.n}|${ahora.piezas}|${ahora.porEnviar}|${total}|${ahora.totalNuevas}`)
  const [elegida, setCategoria] = useState<Categoria>('entradas')
  // La carta es viva: cocina agota y repone, la dueña cambia precios (site/carta.ts).
  const carta = enCarta(useCarta(), llevar ? 'llevar' : 'orden')
  const { id: categoria, nombre: seccion } = CATEGORIAS.find((c) => c.id === elegida) ?? CATEGORIAS[0] ?? { id: elegida, nombre: 'La carta' }
  // Buscar en toda la carta: la tira de categorías se vuelve el campo (`null`: cerrada).
  const [busca, setBusca] = useState<string | null>(null)
  const texto = sinAcentos(busca?.trim() ?? '')
  const visibles = texto ? carta.filter((p) => sinAcentos(`${p.nombre} ${p.nota}`).includes(texto)) : carta.filter((p) => p.categoria === categoria)
  // La línea de la comanda que está abierta (editar, va después, cancelar, cortesía).
  const [abierta, setAbierta] = useState<string | null>(null)
  // En el teléfono la comanda es un menú, y la hoja lo cierra: se recuerda si se vino de ahí para volver al cerrar.
  const menuAbierto = useRef(false)
  const delMenu = useRef(false)
  const [vuelve, setVuelve] = useState(0)
  const abrirLinea = (l: Linea) => {
    delMenu.current = menuAbierto.current
    setAbierta(l.id)
  }
  const cerrarLinea = () => {
    setAbierta(null)
    if (delMenu.current) setVuelve((n) => n + 1)
    delMenu.current = false
  }
  const ancho = useMedia('(min-width: 1024px)')
  const idPanel = useId()
  // La lupa: al cerrar la búsqueda (Esc, «Ver la carta»), el foco vuelve a ella.
  const lupa = useRef<HTMLButtonElement>(null)
  const cerrarBusqueda = () => {
    lupa.current?.focus()
    setBusca(null)
  }
  const rejilla = useRef<HTMLDivElement>(null)
  useEspacioComanda(rejilla)
  // En el teléfono, la píldora aparece en cuanto sale la primera gota (no cuando llega): la gota va hacia ella.
  const [llega, setLlega] = useState(false)

  const cuantas = (id: string) => nuevas.reduce((t, l) => t + (l.platillo === id ? l.cantidad : 0), 0)
  const porCategoria = (c: Categoria) => nuevas.reduce((t, l) => t + (platilloDe(l.platillo).categoria === c ? l.cantidad : 0), 0)
  // El contador de la ficha suma todas las variantes del platillo; al bajar, quita de la más reciente, y antes de lo que anotó él que de lo que pidió la mesa.
  const cambiarEnFicha = (p: Platillo, n: number, origen: Element | null) => {
    const actual = cuantas(p.id)
    if (n > actual) return agregarConGota(p, opcionesDe(p), origen)
    const suyas = nuevas.filter((l) => l.platillo === p.id).reverse()
    const ultima = suyas.find((l) => !l.aparte) ?? suyas[0]
    if (!ultima) return
    // Subir suena cuando la gota llega; bajar, al momento.
    momento(ultima.cantidad <= 1 ? 'quitar' : 'cantidad', { desde: origen })
    if (ultima.cantidad <= 1) quitarLinea(mesa.n, ultima)
    else cambiarCantidad(mesa.n, ultima.id, ultima.cantidad - 1)
  }
  // La comanda tal como quedó tras el último pintado: la gota busca ahí la línea que la recibe.
  const vigentes = useRef(lineas)
  vigentes.current = lineas
  // Desde el desplegable: la gota sale de la ficha cuando lo que se abrió ya se cerró.
  const agregarPersonalizado: AlAgregarOpciones = (p, opciones, cantidad, nota, como) => agregarConGota(p, opciones, origenDe(document.querySelector(`[data-ficha="${p.id}"]`)), cantidad, nota, 320, como)
  const agregarConGota = (p: Platillo, opciones: Opciones, origen: Element | null, cantidad = 1, nota?: string, espera = 0, como?: Como) => {
    if (!ancho) setLlega(true)
    soltarGota({
      origen,
      categoria: colorCategoria ? p.categoria : undefined,
      espera,
      destino: () => destinoDe(vigentes.current, p.id),
      alAgregar: () => {
        agregar(mesa.n, p.id, opciones, cantidad, nota, undefined, como)
        setLlega(false)
      },
      // Suena y se enciende donde la gota toca la comanda (el canto del vidrio, no el texto de la lista).
      alTocar: () => {
        const d = destinoDe(vigentes.current, p.id)
        momento('agregar', d ? { x: d.x / window.innerWidth, y: d.y / window.innerHeight } : { desde: origen })
      },
    })
  }
  // Lo que tarda la gota en llevar el envío del botón al recorrido: la cuenta de vidrio sale cuando llega.
  const [salida, setSalida] = useState<{ id: string; ms: number } | null>(null)
  /**
   * Manda a cocina. No dice «enviada»: la ronda queda en camino y su recorrido espera a que cocina conteste
   * (site/idavuelta.ts). En pantalla ancha, una gota de vidrio lleva el envío del botón al punto del que sale.
   */
  const enviar = (e: MouseEvent<HTMLElement>) => {
    const boton = e.currentTarget
    const id = rondaAbierta(s, mesa.n)
    let salio: string | null = null
    const manda = () => void (salio = enviarACocina(mesa.n)?.id ?? null)
    // Del ícono del botón (la gota es de su tamaño), sólo sobre la tarjeta: el menú del teléfono ya es vidrio.
    const ms = ancho ? soltarGota({ origen: boton.querySelector('svg') ?? boton, destino: () => origenDeRonda(id), alAgregar: manda }) : (manda(), 0)
    if (!salio) return null
    // La ronda se transforma al momento (no espera a la gota como una línea que entra): la gota llega a ella.
    retrasarEntradas(0)
    setSalida({ id: salio, ms })
    momento('enviar', { desde: boton })
    // Su recorrido queda a la vista aunque la lista estuviera deslizada.
    requestAnimationFrame(() => mostrarRonda(salio!))
    return salio
  }

  // Con el motor, mientras llegan las mesas no se dice que no hay nadie.
  if (MOTOR && !s.mesas.length)
    return (
      <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
        <p className="a-etiqueta">Tomar orden</p>
        <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]" role="status">
          Un momento
        </h1>
      </Suelta>
    )
  if (!enServicio(mesa.estado))
    return (
      <>
        <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
          <p className="a-etiqueta">Tomar orden</p>
          <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">{nombreDeMesa(mesa.n)}</h1>
        </Suelta>
        <Tarjeta i={1} className="grid place-items-center px-6 py-16 text-center">
          <span aria-hidden className="grid size-14 place-items-center rounded-full bg-hundido text-suave">
            <Ico icon={Table01Icon} size={24} />
          </span>
          <p className="mt-5 text-[1.25rem] font-light tracking-[-0.02em] text-balance">{LaMesa(mesa.n)} no tiene gente sentada</p>
          <p className="a-etiqueta mt-2 max-w-[38ch] text-pretty">Ábrela desde el mapa de mesas o elige otra para tomarle la orden.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <BotonEnlace a="mesas" icono={ArrowRight01Icon}>
              Ir al mapa de mesas
            </BotonEnlace>
            <CambiarMesa>Elegir otra mesa</CambiarMesa>
          </div>
        </Tarjeta>
      </>
    )

  return (
    <AbrirLinea.Provider value={abrirLinea}>
      {/* El encabezado va en la columna de la carta: así la comanda empieza arriba, a su lado, y le cabe más. */}
      <div ref={rejilla} className="a-orden-rejilla grid grid-cols-1 items-start gap-4 pt-4 sm:pt-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7 xl:col-span-8">
          <Suelta i={0} className="a-orden-cab pb-6 sm:pb-8">
            {/* La bolsa del pedido: cada platillo que se agrega se asoma en ella. */}
            {llevar && <BolsaMini key={llevar.id} pedido={{ ...llevar, lineas: lineas.map((l) => ({ platillo: l.platillo, cantidad: l.cantidad, lista: true })) }} forma="abierta" ancho={104} className="b-orden-bolsa" />}
            <div>
              <p className="a-etiqueta">{llevar ? 'Orden para llevar' : 'Tomar orden'}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">{llevar?.nombre || nombreDeMesa(mesa.n)}</h1>
                {!llevar && <CambiarMesa talla="chico">Cambiar mesa</CambiarMesa>}
              </div>
              {/* El contexto de la mesa en una sola línea de texto, no en fichas que parecen filtros. */}
              {llevar ? (
                <p className="mt-2.5 text-[0.9375rem] text-suave">
                  Para las <span className="font-medium text-tinta tabular-nums">{horaDe(llevar.para)}</span> · {llevar.pagaAhora ? 'paga ahora' : 'paga al recoger'}
                </p>
              ) : (
              <p className="mt-2.5 text-[0.9375rem] text-suave">
                <span className="font-medium text-tinta tabular-nums">{mesa.comensales}</span> {mesa.comensales === 1 ? 'persona' : 'personas'} · atiende{' '}
                <span className="font-medium text-tinta">{MESEROS[mesa.mesero].corto}</span> · llevan <span className="font-medium text-tinta tabular-nums">{mesa.minutos}&nbsp;min</span>
              </p>
              )}
            </div>
          </Suelta>
          <h2 className="sr-only">Carta</h2>
          <Suelta i={0}>
            {/* Las categorías y, a su lado, la lupa: al tocarla la tira se vuelve el campo de búsqueda. */}
            <div className="flex items-center gap-2">
              <div key={busca === null ? 'tira' : 'campo'} className="a-cambia min-w-0 flex-1">
                {busca === null ? (
                  <Pestanas valor={categoria} alCambiar={(c) => (antesDeCambiar(lugarDe(c) - lugarDe(categoria)), setCategoria(c))} cuenta={porCategoria} idPanel={idPanel} />
                ) : (
                  <input
                    type="search"
                    name="buscar-carta"
                    autoFocus
                    autoComplete="off"
                    enterKeyHint="search"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Escape') return
                      e.preventDefault()
                      cerrarBusqueda()
                    }}
                    aria-label="Buscar en la carta"
                    placeholder="Buscar en toda la carta…"
                    className="a-hundido a-buscar block h-11 w-full rounded-full px-5 text-[0.9375rem] outline-offset-2 placeholder:text-suave"
                  />
                )}
              </div>
              <button ref={lupa} type="button" className="a-redondo shrink-0" aria-label={busca === null ? 'Buscar en la carta' : 'Cerrar la búsqueda'} aria-expanded={busca !== null} onClick={() => setBusca(busca === null ? '' : null)}>
                <Ico icon={busca === null ? Search01Icon : Cancel01Icon} size={18} />
              </button>
            </div>
          </Suelta>
          {/* El panel es un div y adentro va la lista: con role en el <ul> los platillos perdían su «lista, N elementos». */}
          <Cambia
            como="solo"
            key={busca === null ? categoria : 'busca'}
            id={idPanel}
            role={busca === null ? 'tabpanel' : 'region'}
            onPointerEnter={(e) => calentarGota(e.currentTarget)}
            aria-label={busca === null ? seccion : 'Resultados de la búsqueda'}
            className="mt-4"
          >
            {busca !== null && (
              <p className="a-etiqueta mb-3" role="status">
                {!texto ? 'Escribe el nombre o un ingrediente.' : visibles.length === 0 ? <span className="sr-only">Nada en la carta con «{busca?.trim()}»</span> : visibles.length === 1 ? '1 platillo' : `${visibles.length} platillos`}
              </p>
            )}
            {visibles.length > 0 && (!busca || texto) ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visibles.map((p, j) => (
                  <Ficha key={p.id} p={p} i={1 + Math.floor(j / 3)} cantidad={cuantas(p.id)} alAgregar={(origen) => agregarConGota(p, opcionesDe(p), origen)} alCambiar={(n, origen) => cambiarEnFicha(p, n, origen)} alAgregarCon={agregarPersonalizado} />
                ))}
              </ul>
            ) : (
              texto && (
                <div className="a-cambia grid place-items-center px-6 py-14 text-center">
                  {/* Ya lo dijo la región viva de arriba: aquí sólo se ve. */}
                  <p aria-hidden className="text-[1.25rem] font-light tracking-[-0.02em] text-balance">
                    Nada en la carta con «{busca?.trim()}»
                  </p>
                  <p className="a-etiqueta mt-2 max-w-[40ch] text-pretty">Prueba con otra palabra, o cierra la búsqueda para ver la carta por categorías.</p>
                  <Boton tono="secundario" className="mt-5" onClick={cerrarBusqueda}>
                    Ver la carta
                  </Boton>
                </div>
              )
            )}
          </Cambia>
        </div>

        {/* En pantalla ancha la comanda va al lado de la carta; en el teléfono y la tableta, en el menú de la píldora. */}
        {ancho && (
          <Tarjeta i={1} hueco="a-comanda-hueco lg:col-span-5 xl:col-span-4" className="a-comanda flex flex-col p-5 sm:p-6" vidrio={comandaLiquida}>
            <Comanda mesa={mesa} cifras={cifras} espera={salida} alEnviar={enviar} />
          </Tarjeta>
        )}
      </div>

      {!ancho && <ComandaPildora mesa={mesa} cifras={cifras} llega={llega} alEnviar={enviar} vuelve={vuelve} alAbrir={(v) => (menuAbierto.current = v)} />}
      <HojaLinea linea={lineas.find((l) => l.id === abierta) ?? null} mesa={mesa.n} alCerrar={cerrarLinea} />
    </AbrirLinea.Provider>
  )
}

/** El botón se despliega en la retícula de mesas: se le puede tomar orden a las que tienen gente sentada. */
function CambiarMesa({ talla, children }: { talla?: 'chico'; children: ReactNode }) {
  const s = useSesion()
  return (
    <ElegirMesa talla={talla} titulo="Cambiar de mesa" nota="Se le puede tomar orden a las mesas con gente sentada." mesas={s.mesas} valor={s.mesa} puede={(m) => enServicio(m.estado)} alElegir={elegirMesa}>
      {children}
    </ElegirMesa>
  )
}
