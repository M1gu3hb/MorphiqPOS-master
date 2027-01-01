import { Alert02Icon, ArrowDataTransferHorizontalIcon, ArrowDown01Icon, ArrowRight01Icon, Calendar03Icon, Cancel01Icon, Clock01Icon, CreditCardIcon, Invoice01Icon, Link01Icon, MoreHorizontalIcon, Notification03Icon, PencilEdit02Icon, QrCodeIcon, Table01Icon, Tick02Icon, UserMultipleIcon, UserSwitchIcon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { faseDeComanda, type Comanda } from '~/data/cocina'
import { conGente, enLista, grupoDe, unionDe } from '~/data/grupos'
import { piezasDe } from '~/data/menu'
import { AHORA, enServicio, esperaCobro, type EstadoMesa, MESEROS, mxn, mxn0, SALON } from '~/data/restaurante'
import { ESTADOS, estadoVisual, horaDeLlegada, mesaDeMuestra, META_ESPERA, MOMENTOS, ORDEN_ESTADOS, type Mesa, type Zona } from '~/data/salon'
import { abreLaMesa, abreYManda, confirma, quierenPedir, sacaDeServicio, usePedidoDe } from '~/portal/pedido'
import { armaElMapa } from '~/site/configuracion'
import { LaMesa, laMesa } from '~/site/nombres'
import { personaActual, usePersona } from '~/site/persona'
import { capacidades, hayCamara } from '~/site/capacidades'
import { MOTOR } from '~/site/datos/encendido'
import { sobreDelPedido } from '~/site/datos/pedido-del-motor'
import { LARGO_DEL_NOMBRE, useNombreDeCuenta, type NombreEnLaHoja } from '~/site/datos/nombre-de-cuenta'
import { seMueve, usePrefs } from '~/site/prefs'
import { mesaDelCodigo, tomarMesaPedida, useMesaPedida } from '~/site/qr'
import { hrefDe, navegar } from '~/site/router'
import { puede } from '~/site/routes'
import { abrirMesa, atender, brutoDe, cobroAbierto, cobroPorSaberse, consumoDe, cuentaAbierta, despues, deshacerUnion, elegirMesa, exigir, liberarMesa, limpiarMesa, lineasDe, llamar, llevarCuenta, moverCuenta, moverReserva, nombreDeMesa, pasarMesa, pedirCuenta, quitarFuera, recibeCuenta, regresarALaEspera, restaurarMesa, restaurarReserva, rondasDe, sentarEspera, separarMesas, servirMesa, sesion, unirMesas, useGesto, useSalon, zonas, type EnEspera, type Sesion } from '~/site/sesion'
import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'
import { cx, Ico, teclasRadio, useMedia, vars, type IconoDe } from '~/ui/base'
import { Cifra, Matriz } from '~/ui/cifra'
import { Boton, BotonEnlace, BotonLiquido, Segmentado } from '~/ui/controles'
import { TextoEnSuLugar } from '~/ui/en-su-lugar'
import { Contador } from '~/ui/entradas'
import { Estado, type TonoEstado } from '~/ui/estado'
import { Cambia } from '~/ui/cambia'
import { useEstirar } from '~/ui/estirar'
import { AnilloMesas } from '~/ui/graficas'
import { Hoja } from '~/ui/hoja'
import { LectorQr } from '~/ui/lector-qr'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableNota, DesplegableTitulo, Menu, MenuBoton, MenuGrupo, MenuLista, MenuOpcion, MenuRaya, MenuRotulo, MenuSub, MenuSubBoton, MenuSubLista } from '~/ui/menus'
import { FiguraMesa, MesaObjeto } from '~/ui/mesa'
import { estorbosEnLinea, useEnCamino } from '~/site/libro-en-linea'
import { mueveEnElMotor, sientaEnElMapa } from '~/site/datos/libro-del-motor'
import { CancelaEnLinea, EnLinea, NingunaApartada, SonEllos } from '~/ui/mesas/en-linea'
import { PideLaMesa } from '~/ui/mesas/pide-la-mesa'
import { avisarAtendida, avisarSiSeQuedo } from '~/ui/mesas/quien-quedo'
import { SeAcaboYaCobrado } from '~/ui/mesas/ya-cobrado'
import { HojaReserva, personas } from '~/ui/mesas/reserva'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { ICONO_PASE, RondaCocina } from '~/ui/vuelta-cocina'
import { HojaEspera } from '~/ui/mesas/espera'
import { JuntarCuentas } from '~/ui/mesas/juntar-cuentas'
import { RESORTES, resorteCss } from '~/tokens'

import { conPendientes, cuantasPiden, ponerPiso, usePisoDeMesas, useRiel } from './piezas/salon-pisos'
import { altoDelPlano, conPuente, Suelo, Unidas } from './piezas/salon-suelo'
import { DiceUnion, useUnirArrastrando } from './piezas/unir-arrastrando'

// Mapa de mesas: el salón visto desde arriba. Cada mesa es un objeto que dice su estado por la forma y el
// material (hueca, con costura, con su arco de espera, maciza, con el canto encendido, esmerilada, hundida, con
// la onda de la llamada) y, al tocarla, abre lo que se puede hacer con ella. La leyenda es la misma figura de cada
// estado, con su cuenta, y resalta sus mesas; no está siempre abierta: sale como menú líquido de su botón o se
// despliega deslizando su asa (lo elige el panel, «Estados en Mesas»).

type Filtro = 'todo' | Zona
/** Las zonas que hay ahora: con el motor son las del negocio y llegan con sus mesas. */
const filtrosDe = (secciones: readonly { id: string; nombre: string }[]): readonly { value: Filtro; label: string }[] => [{ value: 'todo', label: 'Todo' }, ...secciones.map(({ id, nombre }) => ({ value: id, label: nombre }))]

/** Lo que se le manda al servidor desde la ficha de una mesa (site/datos/gesto.ts). */
const GESTOS = ['abrirMesa', 'limpiarMesa', 'quitarFuera', 'pedirCuenta', 'llevarCuenta', 'atender', 'cancelarReserva'] as const

const suma = (mesas: readonly Mesa[], que: 'comensales' | 'sillas') => mesas.reduce((t, m) => t + m[que], 0)
const mesasDe = (n: number) => `${n} ${n === 1 ? 'mesa' : 'mesas'}`
/** Una mesa ya nombrada en la frase: «la 7», «7» o, si le pusieron nombre, su nombre. */
const dichaCon = (antes: string) => (n: number) => nombreDeMesa(n).replace(/^Mesa (?=\d+$)/, antes)
const la = dichaCon('la ')
const La = dichaCon('La ')
const sola = dichaCon('')
const iniciales = (nombre: string) => nombre.split(' ').slice(0, 2).map((x) => x[0]).join('').toUpperCase()
const FORMAS = { redonda: 'redonda', cuadrada: 'cuadrada', larga: 'larga', banco: 'banco de barra' } as const

/** El tono de cada estado en la cabecera de su mesa (ui/estado.tsx). `vivo`: alguien espera ahora mismo. */
const TONO: Record<EstadoMesa, { tono: TonoEstado; vivo?: boolean }> = {
  libre: { tono: 'neutro' },
  reservada: { tono: 'neutro' },
  sentada: { tono: 'neutro' },
  esperando: { tono: 'neutro', vivo: true },
  comiendo: { tono: 'bien' },
  cuenta: { tono: 'alerta' },
  cobrar: { tono: 'alerta', vivo: true },
  limpiar: { tono: 'neutro' },
  llamando: { tono: 'alerta', vivo: true },
  unida: { tono: 'neutro' },
  fuera: { tono: 'neutro' },
}

/** Lo que le falta al orden del servicio: «llevan 9 de 14 min». */
const hace = (min?: number) => (min === undefined ? '' : min <= 0 ? 'ahora mismo' : `hace ${min} min`)

function Plano({ mesas, suelo, filtro, resalta, elegida, puede, alElegir, consumo, alUnir }: { consumo: (n: number) => number; alUnir?: (una: number, otra: number) => void; mesas: readonly Mesa[]; suelo: ReturnType<typeof usePisoDeMesas>; filtro: Filtro; resalta: EstadoMesa | null; elegida: number | null; puede?: (m: Mesa) => boolean; alElegir: (m: Mesa) => void }) {
  // Lo que no entra en el filtro, no es del estado resaltado o (en una mudanza) no puede recibir, se queda tenue.
  const tenue = (m: Mesa) => (resalta !== null && m.estado !== resalta) || (puede !== undefined && !puede(m))
  const fuera = (m: Mesa) => (filtro !== 'todo' && m.zona !== filtro) || tenue(m)
  const juntas = useMemo(() => conPuente(mesas), [mesas])
  const plano = useRef<HTMLDivElement>(null)
  const { va, alBajar } = useUnirArrastrando({ mesas, consumo, plano, alUnir })
  const filas = suelo.secciones.filter(({ id }) => filtro === 'todo' || id === filtro)
  const enFilas = useRef<HTMLDivElement>(null)
  const estira = useEstirar(enFilas, filas.map((x) => x.id).join())
  const hueco = useRef<HTMLDivElement>(null)
  const estiraHueco = useEstirar(hueco, suelo.piso ?? '')
  const recibe = (m: Mesa) => (va?.encima?.n === m.n ? (va.encima.union.ok ? 'si' : 'no') : undefined)
  return (
    <>
      {/* De tablet para arriba: el plano, con cada mesa en su lugar. */}
      <div ref={hueco} {...estiraHueco} className="relative pt-7 max-sm:hidden">
        <div style={altoDelPlano(suelo.alto)}>
          {/* Con el motor sólo están las zonas que el negocio tiene, con su nombre (site/datos/traducir.ts). */}
          {/* Otro piso es otro plano: llega del lado de su pestaña mientras el de antes se va. */}
          <Cambia key={suelo.piso}>
            <div ref={plano} className="a-plano" data-uniendo={va ? '' : undefined} onPointerDown={alBajar}>
              <Suelo
                {...suelo}
                rotulo={(x, style, className) => (
                  <p key={x.id} aria-hidden className={cx('a-etiqueta absolute', className)} style={style}>
                    {x.nombre}
                  </p>
                )}
              />
              <Unidas mesas={mesas} apagadas={(resalta !== null && resalta !== 'unida') || puede !== undefined} />
              {mesas.map((m) => (
                <MesaObjeto key={m.n} mesa={m} enPlano conPuente={juntas.has(m.n)} elegida={m.n === elegida} apagada={fuera(m)} noRecibe={puede !== undefined && !puede(m)} recibe={recibe(m)} alElegir={alElegir} />
              ))}
              <DiceUnion encima={va?.encima} mesas={mesas} />
            </div>
          </Cambia>
        </div>
      </div>
      {/* En el teléfono no cabe un plano que se pueda tocar: las mismas mesas, en filas por zona. */}
      <div ref={enFilas} {...estira} className="grid gap-6 sm:hidden">
        {filas.map(({ id, nombre }) => (
          <div key={id} data-e={id}>
            <p className="a-etiqueta">{nombre}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-3">
              {mesas
                .filter((m) => m.zona === id)
                .map((m) => (
                  <MesaObjeto key={m.n} mesa={m} elegida={m.n === elegida} apagada={tenue(m)} noRecibe={puede !== undefined && !puede(m)} alElegir={alElegir} />
                ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

type PropsLeyenda = { mesas: readonly Mesa[]; resalta: EstadoMesa | null; alResaltar: (e: EstadoMesa | null) => void }

const cuantas = (mesas: readonly Mesa[], e: EstadoMesa) => mesas.filter((m) => m.estado === e).length

/** Los once estados por momento del servicio, cada uno con su figura y su cuenta. Tocar uno resalta sus mesas. */
function ListaEstados({ mesas, resalta, alResaltar, angosta }: PropsLeyenda & { angosta?: boolean }) {
  return (
    <div className="grid gap-x-6 gap-y-2">
      {MOMENTOS.map((mo) => (
        <div key={mo.id} className={cx('grid items-center gap-x-4', !angosta && 'sm:grid-cols-[5.75rem_1fr]')}>
          <p className={cx('a-etiqueta', angosta ? 'px-1.5 pt-2' : 'pt-1.5 sm:pt-0')}>{mo.nombre}</p>
          <ul className={cx('grid gap-x-1', angosta ? 'grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(9.75rem,1fr))]')}>
            {ORDEN_ESTADOS.filter((e) => ESTADOS[e].momento === mo.id).map((e) => {
              const n = cuantas(mesas, e)
              return (
                <li key={e}>
                  <button type="button" aria-pressed={resalta === e} data-vacio={n === 0 ? '' : undefined} className="a-leyenda-item w-full" onClick={() => alResaltar(resalta === e ? null : e)}>
                    <FiguraMesa mesa={mesaDeMuestra(e)} />
                    <span className="min-w-0 flex-1">{ESTADOS[e].nombre}</span>
                    <span className="font-medium tabular-nums">{n}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** Lo que se está resaltando, dicho en corto: «Por cobrar · 2». */
const resumen = (mesas: readonly Mesa[], e: EstadoMesa) => `${ESTADOS[e].nombre} · ${cuantas(mesas, e)}`

/**
 * La leyenda como menú líquido (3.4): el botón «Estados», junto a la zona, se vuelve la tarjeta con los once
 * estados. Al elegir uno la tarjeta vuelve a su botón, que ya dice lo que se resalta; la equis lo quita.
 */
function LeyendaMenu({ mesas, resalta, alResaltar }: PropsLeyenda) {
  const [abierta, setAbierta] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  return (
    <div ref={caja} className="g-estados flex items-center gap-1.5">
      <Desplegable open={abierta} onOpenChange={setAbierta} desde="top">
        <DesplegableBoton flecha aria-label={resalta ? `Estados de las mesas: se resaltan ${ESTADOS[resalta].plural}, ${cuantas(mesas, resalta)}` : 'Estados de las mesas'}>
          {resalta ? resumen(mesas, resalta) : 'Estados'}
        </DesplegableBoton>
        <DesplegableCaja sobre="edge" align="end" style={vars({ '--a-ancho': '29rem' })}>
          <div className="px-1">
            <DesplegableTitulo>Estados de las mesas</DesplegableTitulo>
            <DesplegableNota className="mt-1">Toca uno para resaltar sus mesas en el plano.</DesplegableNota>
          </div>
          <div className="a-desplegable-cuerpo a-desliza mt-3">
            <ListaEstados
              angosta
              mesas={mesas}
              resalta={resalta}
              alResaltar={(e) => {
                alResaltar(e)
                setAbierta(false)
              }}
            />
          </div>
        </DesplegableCaja>
      </Desplegable>
      {resalta && (
        <button
          type="button"
          className="a-redondo a-leyenda-quitar"
          aria-label="Dejar de resaltar"
          onClick={() => {
            // La equis se va con lo resaltado: el foco pasa antes al botón «Estados».
            caja.current?.querySelector<HTMLElement>('button')?.focus()
            alResaltar(null)
          }}
        >
          <Ico icon={Cancel01Icon} size={16} />
        </button>
      )}
    </div>
  )
}

/** Velocidad (px/ms) a partir de la cual un tirón corto basta para abrir o cerrar, aunque no llegue a la mitad. */
const TIRON = 0.11

/**
 * La leyenda plegada al pie del plano: un asa que se toca o se desliza. Hacia abajo se abre (el asa baja con el
 * dedo y deja ver los estados), hacia arriba se cierra; un tirón rápido basta. Con el dedo se desliza sólo desde el
 * agarre de en medio: en lo demás del renglón se toca, y arrastrar desplaza la página. Al soltar, la altura llega con el
 * resorte firme de tokens.ts desde donde quedó. En «calma», sólo se funde.
 */
function LeyendaPlegable({ mesas, resalta, alResaltar }: PropsLeyenda) {
  const [abierta, setAbierta] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const asa = useRef<HTMLButtonElement>(null)
  const id = useId()
  const gesto = useRef<{ y: number; h0: number; total: number; mueve: boolean; huella: { y: number; t: number }[] } | null>(null)
  const sinClic = useRef(false)
  const anim = useRef<Animation | null>(null)

  const llevar = (abrir: boolean) => {
    const el = caja.current
    if (!el) return
    setAbierta(abrir)
    const desde = el.getBoundingClientRect().height
    const hasta = abrir ? el.scrollHeight : 0
    anim.current?.cancel()
    el.style.height = abrir ? 'auto' : '0px'
    if (!seMueve() || Math.abs(hasta - desde) < 1) return
    const { curva, ms } = resorteCss(RESORTES.firme)
    anim.current = el.animate([{ height: `${desde}px` }, { height: `${hasta}px` }], { duration: ms, easing: curva })
    anim.current.onfinish = () => (anim.current = null)
  }

  const bajar = (e: PointerEvent<HTMLButtonElement>) => {
    const el = caja.current
    if (!el || (e.pointerType === 'mouse' && e.button !== 0) || gesto.current) return
    if (e.pointerType === 'touch' && !(e.target instanceof Element && e.target.closest('.a-pliegue-toma'))) return
    const h0 = el.getBoundingClientRect().height
    anim.current?.cancel()
    el.style.height = `${h0}px`
    gesto.current = { y: e.clientY, h0, total: el.scrollHeight, mueve: false, huella: [{ y: e.clientY, t: e.timeStamp }] }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const mover = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesto.current
    const el = caja.current
    if (!g || !el) return
    const dy = e.clientY - g.y
    if (!g.mueve && Math.abs(dy) < 5) return
    g.mueve = true
    // Los últimos ~100 ms del dedo: de ahí sale la velocidad al soltar (una sola muestra es muy ruidosa).
    g.huella.push({ y: e.clientY, t: e.timeStamp })
    while (g.huella.length > 2 && e.timeStamp - g.huella[0].t > 100) g.huella.shift()
    // Dentro del recorrido sigue al dedo; pasado el tope, cada vez cede menos (sin pared dura).
    const crudo = g.h0 + dy
    const h = crudo < 0 ? -Math.sqrt(-crudo) * 2 : crudo > g.total ? g.total + Math.sqrt(crudo - g.total) * 3 : crudo
    el.style.height = `${Math.max(0, h)}px`
  }
  const soltar = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesto.current
    const el = caja.current
    gesto.current = null
    if (!g || !el) return
    if (!g.mueve) {
      el.style.height = abierta ? 'auto' : '0px'
      return
    }
    sinClic.current = true
    const h = el.getBoundingClientRect().height
    const [primera, ultima] = [g.huella[0], g.huella[g.huella.length - 1]]
    // Si el dedo se quedó quieto antes de soltar, no hay tirón: decide la mitad.
    const v = e.timeStamp - ultima.t > 120 ? 0 : (ultima.y - primera.y) / Math.max(16, ultima.t - primera.t)
    const abrir = Math.abs(v) > TIRON ? v > 0 : h > g.total / 2
    llevar(abrir)
  }

  return (
    <section aria-label="Leyenda de estados" className="g-estados a-pliegue mt-5 border-t border-raya" data-abierta={abierta ? '' : undefined}>
      <div id={id} ref={caja} className="a-pliegue-cuerpo" style={{ height: 0 }} inert={!abierta}>
        <div className="pt-5 pb-3">
          <ListaEstados mesas={mesas} resalta={resalta} alResaltar={alResaltar} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          ref={asa}
          type="button"
          className="a-pliegue-asa"
          aria-expanded={abierta}
          aria-controls={id}
          onClick={() => {
            if (sinClic.current) sinClic.current = false
            else llevar(!abierta)
          }}
          onPointerDown={bajar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <span aria-hidden className="a-pliegue-agarre" />
          <span aria-hidden className="a-pliegue-toma" />
          <span className="a-etiqueta">{abierta ? 'Ocultar los estados' : 'Estados de las mesas'}</span>
          {resalta && <span className="text-[0.8125rem] font-medium">{resumen(mesas, resalta)}</span>}
          <Ico icon={ArrowDown01Icon} size={16} className="a-pliegue-flecha ml-auto" />
        </button>
        {resalta && (
          <button
            type="button"
            className="a-redondo a-leyenda-quitar"
            aria-label="Dejar de resaltar"
            onClick={() => {
              asa.current?.focus()
              alResaltar(null)
            }}
          >
            <Ico icon={Cancel01Icon} size={16} />
          </button>
        )}
      </div>
    </section>
  )
}

function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="a-etiqueta">{nombre}</dt>
      <dd className="mt-1 text-[0.9375rem] font-medium">{children}</dd>
    </div>
  )
}

function Mesero({ i }: { i: number }) {
  const m = MESEROS[i]
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="grid size-7 place-items-center rounded-full bg-hundido text-[0.625rem] font-semibold text-suave">
        {m.iniciales}
      </span>
      {m.corto}
    </span>
  )
}

/** Cuánto llevan en la mesa contra el promedio del día. */
function Tiempo({ mesa }: { mesa: Mesa }) {
  const parte = Math.min(1, mesa.minutos / (SALON.estancia * 1.5))
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
        <span className="font-medium tabular-nums">{mesa.minutos} min en la mesa</span>
        <span className="text-suave tabular-nums">Promedio {SALON.estancia} min</span>
      </div>
      <div className="relative mt-2.5 h-1.5 rounded-full bg-hundido" role="img" aria-label={`Lleva ${mesa.minutos} minutos; el promedio de hoy es ${SALON.estancia}`}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${parte * 100}%`, background: mesa.minutos > SALON.estancia ? 'var(--a-alerta)' : 'var(--a-tinta)' }} />
        <span className="absolute -inset-y-1 w-px bg-tinta/50" style={{ left: `${(1 / 1.5) * 100}%` }} />
      </div>
    </div>
  )
}

/** Esperando la comida: lo que llevan contra la meta de cocina. */
function Espera({ mesa }: { mesa: Mesa }) {
  const e = mesa.espera ?? 0
  const pasada = e >= META_ESPERA
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
        <span className="font-medium tabular-nums">{e} min esperando la comida</span>
        <span className={cx('tabular-nums', pasada ? 'font-medium text-alerta' : 'text-suave')}>{pasada ? 'Pasó la meta' : `Meta ${META_ESPERA} min`}</span>
      </div>
      <div className="relative mt-2.5 h-1.5 overflow-hidden rounded-full bg-hundido" role="img" aria-label={`Llevan ${e} minutos esperando la comida; la meta de cocina es ${META_ESPERA}`}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(1, e / META_ESPERA) * 100}%`, background: pasada ? 'var(--a-alerta)' : 'var(--a-tinta)' }} />
      </div>
    </div>
  )
}

/**
 * Lo que esta mesa tiene en cocina: cada ronda con su ida y vuelta (la misma de Tomar orden). De aquí se reintenta
 * la que no llegó y se marca servida la que ya salió; al servirla, su renglón se pliega.
 */
function EnCocina({ rondas }: { rondas: readonly Comanda[] }) {
  const caja = useRef<HTMLDivElement>(null)
  const estira = useEstirar(caja, rondas.map((c) => `${c.id}:${faseDeComanda(c)}`).join())
  return (
    <section aria-label="En cocina" className="mt-6">
      <h3 className="a-etiqueta">En cocina</h3>
      <div ref={caja} {...estira} className="mt-3 grid gap-5">
        {rondas.map((c) => (
          <div key={c.id} data-e={c.id}>
            <RondaCocina c={c} />
          </div>
        ))}
      </div>
    </section>
  )
}

/** Lo de una mesa con gente: consumo, datos, lo que tiene en cocina y el tiempo. */
function Servicio({ mesa, s, nombre }: { mesa: Mesa; s: Sesion; nombre: NombreEnLaHoja | null }) {
  const v = estadoVisual(mesa)
  const consumo = consumoDe(s, mesa.n)
  const anticipo = s.anticipos?.[mesa.n]
  const rondas = rondasDe(s, mesa.n)
  const nuevas = piezasDe(lineasDe(s, mesa.n).filter((l) => !l.enviada))
  return (
    <>
      {/* `parcial`: el motor todavía no manda desde cuándo esperan ni desde cuándo pidieron la cuenta; no se enseñan en cero. */}
      {consumo > 0 || (v !== 'sentada' && !mesa.parcial) ? (
        <>
          <p className="a-etiqueta mt-6">{cobroAbierto(s, mesa.n) || anticipo ? 'Falta por cobrar' : 'Consumo'}</p>
          <Cifra key={mesa.n} valor={consumo} decimales={2} prefijo="$" lectura={mxn(consumo)} ya className="mt-1 text-[2.75rem]" />
        </>
      ) : null /* «Sin pedir» ya lo dice arriba, con su porqué: no se repite. */}
      {anticipo && <p className="a-etiqueta mt-2 tabular-nums">Dejaron un anticipo de {mxn(anticipo.monto / 100)}</p>}
      {nuevas > 0 && <p className="a-etiqueta mt-2">Más {nuevas === 1 ? '1 pieza' : `${nuevas} piezas`} sin enviar a cocina</p>}
      <SeAcaboYaCobrado mesa={mesa.n} lineas={lineasDe(s, mesa.n)} />
      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
        <Dato nombre="Comensales">
          {mesa.comensales} de {mesa.sillas}
        </Dato>
        <Dato nombre="Atiende">
          <Mesero i={mesa.mesero} />
        </Dato>
        <Dato nombre="Llegaron">
          <span className="tabular-nums">{horaDeLlegada(mesa.minutos)}</span>
        </Dato>
        {consumo > 0 ? (
          <Dato nombre="Por persona">
            <span className="tabular-nums">{mxn0(consumo / Math.max(1, mesa.comensales))}</span>
          </Dato>
        ) : (
          <Dato nombre="Llevan">
            <span className="tabular-nums">{mesa.minutos} min</span>
          </Dato>
        )}
        {nombre?.seVe && (
          <div className="col-span-2">
            <Dato nombre="A nombre de">
              <TextoEnSuLugar key={nombre.vez} valor={nombre.nombre} etiqueta={`A nombre de quién está la cuenta de ${laMesa(mesa.n)}`} pista="Escribe un nombre" largo={LARGO_DEL_NOMBRE} puede={() => true} alFoco={nombre.nuevo} alGuardar={nombre.guardar} />
            </Dato>
          </div>
        )}
      </dl>
      {rondas.length > 0 && <EnCocina rondas={rondas} />}
      {v === 'esperando' && !mesa.parcial && <Espera mesa={mesa} />}
      {!mesa.parcial && <Tiempo mesa={mesa} />}
    </>
  )
}

/** Poner la mesa fuera de servicio: el menú sale del botón con los motivos; elegir uno la saca de servicio. */
const MOTIVOS = ['Mesa coja', 'Silla rota', 'Se derramó algo', 'Reservada para evento'] as const
function FueraDeServicio({ mesa, alTerminar, pegada }: { mesa: Mesa; alTerminar?: () => void; pegada?: boolean }) {
  return (
    <div className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-3', pegada ? 'mt-4' : 'mt-8 border-t border-raya pt-5')}>
      <p className="text-[0.875rem] text-suave">¿No se puede usar?</p>
      <Menu>
        <MenuBoton talla="chico" flecha>
          Fuera de servicio
        </MenuBoton>
        <MenuLista align="end">
          <MenuGrupo>
            <MenuRotulo>¿Por qué?</MenuRotulo>
            {MOTIVOS.map((m) => (
              <MenuOpcion
                key={m}
                onSelect={() => {
                  const listo = () => {
                    alTerminar?.()
                    momento('fueraDeServicio')
                    // Por limpiar no se regresa sola: volver a servicio la deja libre (con el motor).
                    const vuelve = !MOTOR || mesa.estado !== 'limpiar'
                    avisar({ titulo: `${nombreDeMesa(mesa.n)} fuera de servicio`, detalle: m, icono: Table01Icon, accion: vuelve ? { texto: 'Deshacer', alHacer: () => void restaurarMesa(mesa, 'fuera') } : undefined })
                  }
                  // Pidieron mientras se elegía el motivo: primero se va con ellos.
                  const quierePedir = () => {
                    alTerminar?.()
                    avisar({ titulo: `${LaMesa(mesa.n)} quiere pedir`, detalle: 'Hay gente en ella: ábrela y cámbialos de mesa. Luego la sacas de servicio.', tono: 'alerta', icono: Notification03Icon })
                  }
                  despues(sacaDeServicio(mesa.n, m), listo, quierePedir)
                }}
              >
                {m}
              </MenuOpcion>
            ))}
          </MenuGrupo>
        </MenuLista>
      </Menu>
    </div>
  )
}

/** Qué se muda sobre el plano: la gente con su cuenta, o una reserva que cambia de mesa. */
type Mudanza = { de: number; que: 'cuenta' | 'reserva' } | { de: 0; que: 'espera'; grupo: EnEspera }

/**
 * Con gente en la mesa, lo que no es el paso siguiente: mudarla a otra mesa (se toca la de destino en el plano),
 * pasarla a otro mesero, unirla a una libre de su zona o separarla, y liberarla si se abrió por error. Un menú que
 * crece desde «⋯» al final de las acciones. Lo que se puede deshacer lo dice su aviso: en hoja, la hoja se cierra
 * para que el aviso responda (una hoja modal vuelve inerte lo de afuera).
 */
function MasAcciones({ mesa, s, alMudar, alUnir, alNombrar, alTerminar }: { mesa: Mesa; s: Sesion; alMudar: (m: Mudanza) => void; alUnir: (una: number, otra: number) => void; /** Su cuenta no tiene nombre y se le puede poner. */ alNombrar?: () => void; alTerminar?: () => void }) {
  const libres = s.mesas.filter((m) => m.zona === mesa.zona && m.estado === 'libre')
  const llama = mesa.estado !== 'llamando'
  const une = mesa.estado !== 'unida'
  const separa = mesa.estado === 'unida' && mesa.unidaCon !== undefined
  const grupo = grupoDe(s.mesas, mesa.n)
  // Las que tienen gente también se pueden juntar. Si las dos ya consumieron, antes se pregunta.
  const ocupadas = s.mesas.filter((m) => m.zona === mesa.zona && conGente(m) && !cobroAbierto(s, m.n) && unionDe(s.mesas, m.n, mesa.n, LaMesa).ok)
  const muda = mesa.estado !== 'unida' && mesa.unidaCon === undefined
  // Servir sin esperar a cocina (se les pasó marcarla): lo que ya llegó allá queda servido.
  const rondas = rondasDe(s, mesa.n)
  const sirve = rondas.some((c) => !c.envio && !c.salio)
  const anticipo = s.anticipos?.[mesa.n]
  // Se abrió la que no era, o se sentaron y se fueron: mientras no hayan pedido nada, se libera.
  const libera = muda && (!mesa.parcial || mesa.estado === 'sentada') && rondas.length === 0 && lineasDe(s, mesa.n).length === 0 && consumoDe(s, mesa.n) === 0 && !cobroAbierto(s, mesa.n) && !cobroPorSaberse(s, mesa.n) && !(anticipo && brutoDe(s, mesa.n) > 0)
  return (
    <Menu>
      <MenuBoton redondo talla="chico" className="-mt-1 shrink-0 pm-acciones" aria-label={`Más acciones de ${laMesa(mesa.n)}`}>
        <Ico icon={MoreHorizontalIcon} size={20} />
      </MenuBoton>
      <MenuLista align="end">
        {sirve && (
          <MenuOpcion
            icono={ICONO_PASE}
            onSelect={() => {
              servirMesa(mesa.n)
              momento('servida')
            }}
          >
            Marcar como servida
          </MenuOpcion>
        )}
        {muda && (
          <MenuOpcion icono={ArrowDataTransferHorizontalIcon} onSelect={() => alMudar({ de: mesa.n, que: 'cuenta' })}>
            Mover a otra mesa
          </MenuOpcion>
        )}
        <MenuSub>
          <MenuSubBoton icono={UserSwitchIcon}>Pasar a otro mesero</MenuSubBoton>
          <MenuSubLista>
            <MenuGrupo>
              <MenuRotulo>{MESEROS[mesa.mesero].nadie ? 'Nadie la atiende' : `La atiende ${MESEROS[mesa.mesero].corto}`}</MenuRotulo>
              {MESEROS.map((m, i) =>
                i === mesa.mesero || m.nadie ? null : (
                  <MenuOpcion
                    key={m.nombre}
                    onSelect={() => {
                      const antes = mesa.mesero
                      despues(pasarMesa(mesa.n, i), () => {
                        alTerminar?.()
                        momento('mudanza')
                        avisar({
                          titulo: `${LaMesa(mesa.n)} ahora es de ${m.corto}`,
                          detalle: MESEROS[antes].nadie ? 'Con lo que tiene en cocina' : `Se la pasó ${MESEROS[antes].corto}, con lo que tiene en cocina`,
                          icono: UserSwitchIcon,
                          accion: MESEROS[antes].nadie ? undefined : { texto: 'Deshacer', alHacer: () => pasarMesa(mesa.n, antes) },
                        })
                      })
                    }}
                  >
                    {m.corto}
                    <span className="ml-auto pl-6 text-[0.8125rem] font-normal text-suave tabular-nums">{mesasDe(s.mesas.filter((x) => enServicio(x.estado) && x.mesero === i).length)}</span>
                  </MenuOpcion>
                ),
              )}
            </MenuGrupo>
          </MenuSubLista>
        </MenuSub>
        {alNombrar && (
          <MenuOpcion icono={PencilEdit02Icon} onSelect={alNombrar}>
            Ponerle nombre
          </MenuOpcion>
        )}
        {(une || separa) && (
          <MenuSub>
            <MenuSubBoton icono={Link01Icon}>{separa ? 'Sumar otra mesa' : 'Unir con otra mesa'}</MenuSubBoton>
            <MenuSubLista>
              {[
                { rotulo: `Libres en ${zonas()[mesa.zona].nombre.toLowerCase()}`, mesas: libres },
                { rotulo: 'Con gente', mesas: ocupadas },
              ].map(
                ({ rotulo, mesas }, i) =>
                  (i === 0 || mesas.length > 0) && (
                    <MenuGrupo key={rotulo}>
                      <MenuRotulo>{rotulo}</MenuRotulo>
                      {mesas.map((m) => (
                        <MenuOpcion
                          key={m.n}
                          onSelect={() => {
                            alUnir(m.n, mesa.n)
                            alTerminar?.()
                          }}
                        >
                          {nombreDeMesa(m.n)}
                          <span className="ml-auto pl-6 text-[0.8125rem] font-normal text-suave tabular-nums">{i === 1 ? (consumoDe(s, m.n) > 0 ? mxn0(consumoDe(s, m.n)) : 'sin pedir') : m.sillas === 1 ? '1 lugar' : `${m.sillas} lugares`}</span>
                        </MenuOpcion>
                      ))}
                      {!mesas.length && <MenuOpcion disabled>No hay mesas libres junto a esta</MenuOpcion>}
                    </MenuGrupo>
                  ),
              )}
            </MenuSubLista>
          </MenuSub>
        )}
        {separa && (
          <MenuOpcion
            icono={Link01Icon}
            onSelect={() => {
              // Para deshacer se vuelven a unir igual: a la que trae la cuenta, una por una, las que se le sumaron.
              const [cuenta, ...sumadas] = grupo
              const estaLibre = (n: number) => sesion().mesas.find((x) => x.n === n)?.estado === 'libre'
              const volver = ([n, ...faltan]: readonly number[]) => {
                if (n !== undefined) despues(estaLibre(n) ? unirMesas(n, cuenta) : undefined, () => volver(faltan))
              }
              despues(separarMesas(mesa.n), () => {
                alTerminar?.()
                momento('separar')
                avisar({
                  titulo: `Mesas ${enLista(grupo.map(sola))} separadas`,
                  icono: Link01Icon,
                  // Si alguna traía su cuenta, o ya pagó, no hay cómo volver a juntarlas.
                  accion: sumadas.every(estaLibre) ? { texto: 'Deshacer', alHacer: () => volver(sumadas) } : undefined,
                })
              })
            }}
          >
            {grupo.length > 2 ? `Separar las ${grupo.length} mesas` : `Separar de ${laMesa(mesa.unidaCon!)}`}
          </MenuOpcion>
        )}
        {libera && (
          <MenuOpcion
            icono={Table01Icon}
            onSelect={() => {
              despues(liberarMesa(mesa.n), () => {
                // Con una reserva en pie no queda libre, sino apartada.
                const quedo = sesion().mesas.find((x) => x.n === mesa.n)?.estado ?? 'libre'
                alTerminar?.()
                momento('limpia')
                avisar({ titulo: `${nombreDeMesa(mesa.n)} libre otra vez`, detalle: anticipo ? `No pidieron nada. Queda su anticipo de ${mxn(anticipo.monto / 100)}: lo resuelve gerencia.` : 'No pidieron nada', icono: Table01Icon, accion: !MOTOR ? { texto: 'Deshacer', alHacer: () => void restaurarMesa(mesa, quedo) } : undefined })
              })
            }}
          >
            Liberar la mesa
          </MenuOpcion>
        )}
        {llama && !MOTOR && (
          // En el restaurante la llamada llega de la mesa (su botón o su QR). Aquí no hay mesa de verdad: se simula.
          <>
            <MenuRaya />
            <MenuGrupo>
              <MenuRotulo>Simulación</MenuRotulo>
              <MenuOpcion
                icono={Notification03Icon}
                onSelect={() => {
                  llamar(mesa.n)
                  momento('llamada')
                  avisar({ titulo: `${LaMesa(mesa.n)} llama al mesero`, tono: 'alerta', icono: Notification03Icon, fuera: { url: `${hrefDe('mesas')}?mesa=${mesa.n}`, etiqueta: `llama-${mesa.n}` } })
                }}
              >
                La mesa llama al mesero
              </MenuOpcion>
            </MenuGrupo>
          </>
        )}
      </MenuLista>
    </Menu>
  )
}

/** Lo que se puede hacer con una mesa, según su estado. */
function Detalle({ mesa, s, alTerminar, irA, alMudar, alUnir, alReservar }: { mesa: Mesa; s: Sesion; alTerminar?: () => void; irA: (n: number) => void; alMudar: (m: Mudanza) => void; alUnir: (una: number, otra: number) => void; alReservar: (n: number) => void }) {
  const [comensales, setComensales] = useState(Math.min(2, mesa.sillas))
  // Quien abre la mesa suele ser quien la atiende: sale ya elegido quien entró con su PIN, si atiende mesas.
  // A la mesera no se le pregunta (son sus mesas); caja y la dueña sí pueden asignarla a otro.
  const quien = personaActual()
  const soloYo = quien?.rol === 'mesero' && quien.mesero != null
  const cobra = cobraQuienEsta()
  const pedido = usePedidoDe(mesa)
  const nombre = useNombreDeCuenta(mesa)
  const [escogido, setMesero] = useState(() => (MOTOR ? undefined : (quien?.mesero ?? mesa.mesero)))
  // Con el motor sale elegido quien la tiene de fijo; si no es de nadie, quien entró.
  const mesero = escogido ?? (soloYo || MESEROS[mesa.mesero]?.nadie ? (quien?.mesero ?? 0) : mesa.mesero)
  // Con el motor, mientras el servidor contesta su botón gira y no se toca dos veces.
  const [abre, limpia, regresa, pide, lleva, atiende, cancela] = GESTOS.map((g) => useGesto(g, String(mesa.n))?.fase === 'enviando')
  const seSienta = useEnCamino(mesa.reserva?.enLinea)
  const confirmando = useGesto('confirmarPedido', typeof __MOTOR__ !== 'undefined' && __MOTOR__ && pedido ? sobreDelPedido(mesa.n) : '')?.fase === 'enviando'
  const v = estadoVisual(mesa)
  const p = TONO[mesa.estado]
  const consumo = consumoDe(s, mesa.n)
  const orden = (e: React.MouseEvent<HTMLButtonElement>) => {
    elegirMesa(mesa.n)
    navegar('orden', e.currentTarget)
  }
  const cobrar = (e: React.MouseEvent<HTMLButtonElement>) => {
    elegirMesa(mesa.n)
    navegar('cobrar', e.currentTarget)
  }

  /** La cabecera de toda mesa: su estado y qué significa; `mas`, el menú de lo que no es el paso siguiente, a su derecha. */
  const cabeza = (texto?: ReactNode, mas?: ReactNode, significa: string = ESTADOS[mesa.estado].significa) => (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Estado tono={p.tono} vivo={p.vivo} talla="grande" icono={mesa.estado === 'reservada' ? Calendar03Icon : mesa.estado === 'unida' ? Link01Icon : undefined}>
          {texto ?? ESTADOS[mesa.estado].nombre}
        </Estado>
        {significa && <p className="mt-3 max-w-[40ch] text-[0.875rem] text-suave">{significa}</p>}
      </div>
      {mas}
    </div>
  )

  // Desde su código, una mesa sin abrir también llama: se abre aquí mismo, y al abrirla deja de llamar.
  const llaman = mesa.estado === 'llamando' ? `Llaman al mesero ${hace(mesa.llamada?.hace)}` : undefined
  const es = llaman && v === 'libre' ? 'libre' : llaman && v === 'reservada' && mesa.reserva ? 'reservada' : mesa.estado

  // Pidieron desde sus teléfonos: lo único que importa ahora es confirmarlo con ellos.
  if (pedido)
    return (
      <div>
        {cabeza(`Quieren pedir ${hace(mesa.llamada?.hace)}`, pedido.sinAbrir ? undefined : <MasAcciones mesa={mesa} s={s} alMudar={alMudar} alUnir={alUnir} alTerminar={alTerminar} />, !pedido.sinAbrir ? '' : mesa.cobrado === undefined ? `Se sentaron solos: nadie ha abierto ${laMesa(mesa.n)}.` : `La cuenta de ${laMesa(mesa.n)} ya se pagó: abrirla empieza otra.`)}
        <PideLaMesa
          mesa={mesa}
          pedido={pedido}
          alMandar={(ids, desde) => {
            const salio = () => {
              momento(ids.length ? 'enviar' : pedido.sinAbrir ? 'abrirMesa' : 'opcion', { desde })
              alTerminar?.()
              avisarSiSeQuedo(mesa)
            }
            if (!pedido.sinAbrir) return void despues(confirma(mesa.n, ids), salio)
            despues(abreYManda(mesa.n, pedido.gente.length, mesero, ids), salio, () => {
              alTerminar?.()
              avisar({ titulo: 'Ese pedido ya se borró', detalle: 'Pasó mucho tiempo sin confirmarse. Pídeles que lo manden otra vez.', tono: 'alerta', icono: Clock01Icon })
            })
          }}
          alOtra={(e) => {
            if (!pedido.sinAbrir) return orden(e)
            despues(abreLaMesa(mesa.n, pedido.gente.length, mesero), () => momento('abrirMesa'))
          }}
          cargando={confirmando || abre || atiende}
        />
      </div>
    )

  if (es === 'libre')
    return (
      <div>
        {cabeza(llaman ?? `Libre · ${mesa.sillas === 1 ? '1 lugar' : `${mesa.sillas} lugares`}`)}
        <div className="mt-6 flex items-center justify-between gap-4">
          <p className="text-[0.9375rem] font-medium">Comensales</p>
          <Contador talla="grande" etiqueta="Comensales" valor={comensales} min={1} max={mesa.sillas} alCambiar={setComensales} />
        </div>
        {soloYo ? (
          // Quien atiende mesas abre las suyas: no elige entre cinco nombres, ya viene puesto.
          <p className="mt-6 flex items-baseline justify-between gap-4 text-[0.9375rem]">
            <span className="font-medium">Quién atiende</span>
            <span className="text-suave">
              <span className="font-medium text-tinta">{MESEROS[mesero].corto}</span> · tú
            </span>
          </p>
        ) : (
          <>
            <p className="mt-6 text-[0.9375rem] font-medium">Quién atiende</p>
            {/* Sólo uno atiende: un grupo de radios (una parada de Tab, flechas para cambiar). */}
            <div role="radiogroup" aria-label="Quién atiende" className="mt-3 flex flex-wrap gap-2">
              {MESEROS.map((m, i) =>
                m.nadie ? null : (
                  <button key={m.nombre} type="button" role="radio" aria-checked={i === mesero} tabIndex={i === mesero ? 0 : -1} onKeyDown={teclasRadio} onClick={() => setMesero(i)} className={cx('a-pestana', i !== mesero && 'a-hundido')}>
                    {m.corto}
                  </button>
                ),
              )}
            </div>
          </>
        )}
        <BotonLiquido
          className="mt-8 w-full"
          icono={ArrowRight01Icon}
          cargando={abre}
          onClick={() => {
            despues(abrirMesa(mesa.n, comensales, mesero), () => {
              momento('abrirMesa')
              // En hoja el paso que sigue es «Tomar orden» ahí mismo: la hoja se queda y deshacer vive en «⋯ · Liberar la mesa».
              avisar({ titulo: `${nombreDeMesa(mesa.n)} abierta`, detalle: `${personas(comensales)} con ${MESEROS[mesero].corto}`, icono: Table01Icon, accion: alTerminar ? undefined : { texto: 'Deshacer', alHacer: () => void restaurarMesa(mesa, 'sentada') } })
            })
          }}
        >
          Abrir mesa
        </BotonLiquido>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-raya pt-5">
          <p className="text-[0.875rem] text-suave">¿Vienen más tarde?</p>
          <Boton tono="secundario" talla="chico" antes={Calendar03Icon} onClick={() => alReservar(mesa.n)} aria-haspopup="dialog">
            Reservarla
          </Boton>
        </div>
        <FueraDeServicio mesa={mesa} alTerminar={alTerminar} pegada />
      </div>
    )

  if (es === 'reservada' && mesa.reserva) {
    const [h, min] = mesa.reserva.hora.split(':').map(Number)
    const faltan = h * 60 + min - (AHORA.hora * 60 + AHORA.minuto)
    return (
      <div>
        {cabeza(llaman)}
        <div className="mt-6 flex items-end justify-between gap-4">
          <Matriz texto={mesa.reserva.hora} alto={46} lectura={`Reserva a las ${mesa.reserva.hora}`} />
          <p className="a-etiqueta pb-1 tabular-nums">{faltan > 0 ? `Faltan ${faltan} min` : 'Ya es hora'}</p>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
          <Dato nombre="A nombre de">{mesa.reserva.nombre}</Dato>
          <Dato nombre="Para">{personas(mesa.reserva.personas)}</Dato>
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <Boton
            icono={ArrowRight01Icon}
            cargando={abre || seSienta}
            onClick={() => {
              const { enLinea } = mesa.reserva!
              despues(typeof __MOTOR__ !== 'undefined' && __MOTOR__ && enLinea ? sientaEnElMapa(enLinea, mesa.n) : abrirMesa(mesa.n, Math.min(mesa.reserva!.personas, mesa.sillas), MOTOR ? mesero : mesa.mesero), () => {
                momento('abrirMesa')
                avisar({ titulo: `${nombreDeMesa(mesa.n)} abierta`, detalle: `${mesa.reserva!.nombre}, ${personas(mesa.reserva!.personas)}`, icono: Table01Icon, accion: alTerminar || MOTOR ? undefined : { texto: 'Deshacer', alHacer: () => void restaurarMesa(mesa, 'sentada') } })
              })
            }}
          >
            Sentar ahora
          </Boton>
          <Boton tono="secundario" antes={ArrowDataTransferHorizontalIcon} onClick={() => alMudar({ de: mesa.n, que: 'reserva' })}>
            Cambiar de mesa
          </Boton>
          {mesa.reserva.enLinea ? (
            <CancelaEnLinea mesa={mesa} alTerminar={alTerminar} />
          ) : (
            <Boton
              tono="fantasma"
              cargando={cancela}
              onClick={() => {
                despues(liberarMesa(mesa.n), () => {
                  // Una hoja modal vuelve inerte lo que queda fuera, también el aviso: se cierra para que «Deshacer» responda.
                  alTerminar?.()
                  avisar({
                    titulo: `Reserva de ${laMesa(mesa.n)} cancelada`,
                    detalle: `${mesa.reserva!.nombre}, ${mesa.reserva!.hora}`,
                    tono: 'alerta',
                    icono: Calendar03Icon,
                    accion: {
                      texto: 'Deshacer',
                      alHacer: () => despues(restaurarReserva(mesa), () => avisar({ titulo: `La reserva de ${laMesa(mesa.n)} sigue en pie`, icono: Calendar03Icon })),
                    },
                  })
                })
              }}
            >
              Cancelar reserva
            </Boton>
          )}
        </div>
      </div>
    )
  }

  if (mesa.estado === 'limpiar')
    return (
      <div>
        {mesa.parcial ? cabeza() : mesa.cobrado === undefined ? cabeza(`Por limpiar · se mudaron ${hace(mesa.pagoHace)}`, undefined, 'Se cambiaron de mesa y su cuenta se fue con ellos: falta limpiarla.') : mesa.cocina ? cabeza(`Ya pagó · cobrada ${hace(mesa.pagoHace)}`, undefined, 'Siguen ahí: esperan lo último que pidieron.') : cabeza(`Por limpiar · cobrada ${hace(mesa.pagoHace)}`)}
        {mesa.cocina?.fase === 'listo' && (
          <Estado tono="alerta" talla="grande" className="a-cambia mt-3">
            Ya está listo: llévaselo
          </Estado>
        )}
        <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5">
          {!mesa.parcial && (
            <Dato nombre="Se cobró">
              <span className="tabular-nums">{mesa.cobrado ? mxn(mesa.cobrado) : 'Nada: la cuenta sigue abierta'}</span>
            </Dato>
          )}
          <Dato nombre="Atendió">
            <Mesero i={mesa.mesero} />
          </Dato>
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          {mesa.cocina?.fase === 'listo' && (
            <Boton
              className="a-cambia"
              onClick={() => {
                servirMesa(mesa.n)
                momento('servida')
              }}
            >
              Marcar como servida
            </Boton>
          )}
          <Boton
            tono={mesa.cocina ? 'secundario' : undefined}
            icono={Tick02Icon}
            cargando={limpia}
            onClick={() => {
              despues(limpiarMesa(mesa.n), () => {
                momento('limpia')
                avisar({ titulo: `${nombreDeMesa(mesa.n)} limpia`, detalle: 'Lista para sentar gente', icono: Table01Icon })
              })
            }}
          >
            Mesa limpia
          </Boton>
        </div>
        <FueraDeServicio mesa={mesa} alTerminar={alTerminar} />
      </div>
    )

  if (mesa.estado === 'fuera')
    return (
      <div>
        {cabeza()}
        <dl className="mt-6 grid gap-5">
          <Dato nombre="Motivo">{mesa.motivo ?? 'Sin motivo anotado'}</Dato>
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <Boton
            icono={ArrowRight01Icon}
            cargando={regresa}
            onClick={() => {
              despues(quitarFuera(mesa.n), () => {
                momento('enServicio')
                avisar({ titulo: `${nombreDeMesa(mesa.n)} otra vez en servicio`, icono: Table01Icon })
              })
            }}
          >
            Volver a servicio
          </Boton>
        </div>
      </div>
    )

  // De aquí en adelante, una mesa con gente (sentada, esperando, comiendo, cuenta, por cobrar, llamando o unida).
  const otra = mesa.estado === 'unida' && mesa.unidaCon !== undefined ? s.mesas.find((m) => m.n === mesa.unidaCon) : undefined
  const grupo = grupoDe(s.mesas, mesa.n).flatMap((n) => s.mesas.find((m) => m.n === n) ?? [])
  /** Ésta ya pagó lo suyo y falta otra del grupo. */
  const yaPago = !!otra && mesa.cobrado !== undefined && !cuentaAbierta(s, mesa.n)
  const sinCuenta = mesa.estado === 'unida' && otra && (mesa.parcial ? mesa.antes === 'libre' : yaPago || (consumo === 0 && consumoDe(s, otra.n) > 0))
  const cuentaPedida = esperaCobro(v)
  // «Tomar orden» es el botón principal en estas mesas; en las demás va como secundario (sin repetirlo). Mientras
  // esperan la comida también: servir se hace en la ronda que ya salió («En cocina»), no antes de que salga.
  const ordenEsPrimario = !(v === 'comiendo' || v === 'cuenta' || v === 'cobrar')
  return (
    <div>
      {cabeza(mesa.estado === 'llamando' ? `Llaman al mesero ${hace(mesa.llamada?.hace)}` : cuentaPedida ? `${ESTADOS[v].nombre}${mesa.cuentaHace ? ` hace ${mesa.cuentaHace} min` : ''}` : undefined, <MasAcciones mesa={mesa} s={s} alMudar={alMudar} alUnir={alUnir} alNombrar={nombre?.ponerle} alTerminar={alTerminar} />)}

      {mesa.estado === 'llamando' && (
        <p className="mt-4 rounded-control bg-hundido px-4 py-3 text-[0.875rem]">
          {mesa.llamada?.motivo === 'tiempo' ? 'Se pasó el tiempo de espera. ' : 'Piden al mesero. '}
          <span className="text-suave">Antes estaba {ESTADOS[v].nombre.toLowerCase()}.</span>
        </p>
      )}
      {mesa.estado === 'unida' && otra && (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-control bg-hundido px-4 py-3">
          <p className="text-[0.9375rem]">
            Unida con <span className="font-medium">{enLista(grupo.filter((m) => m.n !== mesa.n).map((m) => laMesa(m.n)))}</span>
            <span className="a-etiqueta mt-0.5 block tabular-nums">
              {suma(grupo, 'comensales')} comensales en el grupo · {suma(grupo, 'sillas')} lugares
            </span>
          </p>
          <Boton tono="fantasma" talla="chico" onClick={() => irA(otra.n)}>
            Ver
          </Boton>
        </div>
      )}

      {mesa.reserva?.enLinea && <SonEllos mesa={mesa} />}
      <SinSaberse mesa={mesa} s={s} alVer={cobra ? cobrar : undefined} />

      {sinCuenta ? (
        <p className="mt-6 text-[0.9375rem] text-suave tabular-nums">{yaPago ? `Su cuenta ya se pagó: ${mxn(mesa.cobrado!)}. Falta la de ${laMesa(otra!.n)}.` : `La cuenta del grupo va en ${laMesa(otra!.n)}.`}</p>
      ) : (
        <Servicio mesa={mesa} s={s} nombre={nombre} />
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        {sinCuenta ? (
          <Boton icono={ArrowRight01Icon} onClick={() => irA(otra!.n)}>
            Ir a {laMesa(otra!.n)}
          </Boton>
        ) : v === 'comiendo' ? (
          <Boton
            icono={ArrowRight01Icon}
            antes={Invoice01Icon}
            cargando={pide}
            onClick={() => {
              despues(pedirCuenta(mesa.n), () => {
                alTerminar?.()
                avisar({ titulo: `${LaMesa(mesa.n)} pidió la cuenta`, detalle: mxn(consumo), tono: 'alerta', icono: Invoice01Icon, accion: { texto: 'Deshacer', alHacer: () => void restaurarMesa(mesa, 'cuenta') } })
              })
            }}
          >
            Pedir la cuenta
          </Boton>
        ) : v === 'cuenta' ? (
          <Boton
            icono={ArrowRight01Icon}
            antes={Invoice01Icon}
            cargando={lleva}
            onClick={() => {
              despues(llevarCuenta(mesa.n), () => {
                momento('cuentaLlevada')
                avisar({ titulo: `La cuenta llegó a ${laMesa(mesa.n)}`, detalle: mxn(consumo), icono: Invoice01Icon })
              })
            }}
          >
            Llevar la cuenta
          </Boton>
        ) : v === 'cobrar' ? (
          cobra ? (
            <Boton tono="acento" antes={Invoice01Icon} onClick={cobrar}>
              Cobrar
            </Boton>
          ) : (
            <p className="a-etiqueta self-center">La cobra la caja.</p>
          )
        ) : (
          <Boton icono={ArrowRight01Icon} onClick={orden}>
            Tomar orden
          </Boton>
        )}
        {mesa.estado === 'llamando' && (
          <Boton
            tono="acento"
            antes={Notification03Icon}
            cargando={atiende}
            onClick={() => {
              despues(atender(mesa.n), () => {
                momento('atendida')
                avisarAtendida(mesa)
              })
            }}
          >
            Atender
          </Boton>
        )}
        {!sinCuenta && !ordenEsPrimario && (
          <Boton tono="secundario" onClick={orden}>
            Tomar orden
          </Boton>
        )}
        {mesa.estado === 'unida' && !sinCuenta && consumo > 0 && cobra && (
          <Boton tono="secundario" antes={Invoice01Icon} onClick={cobrar}>
            Cobrar
          </Boton>
        )}
      </div>
    </div>
  )
}

/** La terminal no contestó: su cobro queda pendiente hasta que alguien lo termine en Cobrar. */
const sinSaberse = (s: Sesion, n: number) => (cobroPorSaberse(s, n)?.vuelta.fase === 'fallo' ? cobroPorSaberse(s, n) : undefined)
function SinSaberse({ mesa, s, alVer }: { mesa: Mesa; s: Sesion; /** Quien está aquí cobra. */ alVer?: (e: React.MouseEvent<HTMLButtonElement>) => void }) {
  const suyo = sinSaberse(s, mesa.n)
  if (!suyo) return null
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-control bg-hundido px-4 py-3">
      <p className="text-[0.875rem] text-pretty">
        No se sabe si pasó su tarjeta. <span className="text-suave tabular-nums">Son {mxn(suyo.toma.cobro.aPagar)}{alVer ? '.' : ': lo termina la caja.'}</span>
      </p>
      {alVer && (
        <Boton tono="fantasma" talla="chico" onClick={alVer}>
          Ver
        </Boton>
      )}
    </div>
  )
}

/** Los estados con gente comparten ficha (el consumo no vuelve a contar desde cero); los demás la reinician. */
const claveDe = (m: Mesa) => (enServicio(estadoVisual(m)) ? 'servicio' : estadoVisual(m))

const subtitulo = (m: Mesa) => `${zonas()[m.zona].nombre} · ${FORMAS[m.forma]}${m.forma === 'banco' ? '' : ` para ${m.sillas}`}`

/** En «Ventas y cobro» se puede decir que sólo cobre la caja: al mesero ya no se le ofrece. */
function cobraQuienEsta() {
  const quien = personaActual()
  return !quien || puede(quien.rol, 'cobrar')
}

type Pendiente = { mesa: Mesa; que: string; /** Lo otro que también hay que llevarle. */ ademas: string[]; cuando?: string; icono: IconoDe; urge?: boolean }

/**
 * Lo que pide atención en el salón, en el orden en que conviene atenderlo. Una mesa sale una sola vez, con lo que más urge. Su comida
 * lista y su cuenta (`SIEMPRE`) se dicen aunque otra cosa vaya primero: lo que urge no las esconde.
 */
function pendientesDe(s: Sesion): Pendiente[] {
  const SIEMPRE = true
  const pasos: readonly [(m: Mesa) => boolean, (m: Mesa) => Omit<Pendiente, 'mesa' | 'ademas'>, siempre?: true][] = [
    [(m) => m.estado === 'llamando', (m) => ({ que: m.llamada?.motivo === 'tiempo' ? 'Se pasó su tiempo de espera' : quierenPedir(m) ? 'Quieren pedir' : 'Llama al mesero', cuando: hace(m.llamada?.hace), icono: Notification03Icon, urge: true })],
    [(m) => !!sinSaberse(s, m.n), () => ({ que: 'No se sabe si pasó su tarjeta', icono: CreditCardIcon, urge: true })],
    [(m) => m.cocina?.fase === 'fallo', () => ({ que: 'Su comanda no llegó a cocina', icono: Alert02Icon, urge: true })],
    [(m) => m.cocina?.fase === 'listo', () => ({ que: 'Su comida está lista: llévala', icono: ICONO_PASE, urge: true }), SIEMPRE],
    // Con una tarjeta sin saberse, no: no se le vuelve a cobrar hasta saber si pasó.
    [(m) => estadoVisual(m) === 'cobrar' && !sinSaberse(s, m.n), () => ({ que: cobraQuienEsta() ? 'Ya tiene la cuenta: cóbrale' : 'Ya tiene la cuenta: la cobra la caja', icono: Invoice01Icon }), SIEMPRE],
    [(m) => estadoVisual(m) === 'cuenta', (m) => ({ que: 'Pidió la cuenta: llévasela', cuando: m.cuentaHace ? `hace ${m.cuentaHace} min` : undefined, icono: Invoice01Icon }), SIEMPRE],
    [(m) => estadoVisual(m) === 'esperando' && (m.espera ?? 0) >= META_ESPERA, (m) => ({ que: 'Espera su comida de más', cuando: `${m.espera} min`, icono: Clock01Icon })],
    [(m) => m.estado === 'limpiar' && !!m.cocina, () => ({ que: 'Ya pagó y espera lo último que pidió', icono: Clock01Icon })],
    [(m) => m.estado === 'limpiar', (m) => ({ que: 'Falta limpiarla', cuando: m.parcial ? undefined : m.cobrado === undefined ? 'se mudaron' : `cobrada ${hace(m.pagoHace)}`, icono: Table01Icon })],
  ]
  const vistas = new Set<number>()
  return pasos.flatMap(([es, dice], i) =>
    s.mesas
      .filter((m) => es(m) && !vistas.has(m.n))
      .map((m) => {
        vistas.add(m.n)
        const ademas = pasos.slice(i + 1).flatMap(([tambien, suyo, siempre]) => (siempre && tambien(m) ? [suyo(m).que] : []))
        return { mesa: m, ...dice(m), ademas }
      }),
  )
}

const CABEN_PENDIENTES = 6

/**
 * Cuando no hay mesa elegida: cómo va el salón y, sobre todo, qué sigue. La cola es lo que se atiende, en orden (lo
 * que llama, lo que no llegó, lo listo, las cuentas, lo que falta limpiar); tocar un renglón abre su mesa. Los totales
 * del día viven en «El día»: aquí sólo lo que se puede hacer desde el plano.
 */
function Resumen({ s, alElegir, alReservar }: { s: Sesion; alElegir: (m: Mesa) => void; alReservar: () => void }) {
  const sentadas = s.mesas.filter((m) => enServicio(estadoVisual(m)))
  const comensales = sentadas.reduce((t, m) => t + m.comensales, 0)
  const lugares = s.mesas.reduce((t, m) => t + m.sillas, 0)
  // También la que sigue en pie mientras otros ocupan su mesa.
  const reservas = s.mesas.filter((m) => m.reserva).sort((a, b) => a.reserva!.hora.localeCompare(b.reserva!.hora))
  const pendientes = pendientesDe(s)
  const libres = s.mesas.filter((m) => m.estado === 'libre').length
  const arma = armaElMapa(usePersona()?.rol)
  return (
    <>
      <Tarjeta i={2} hueco="g-sigue" className="p-6 sm:p-7">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="a-etiqueta">Qué sigue</h2>
          {pendientes.length > 0 && <p className="a-etiqueta tabular-nums">{pendientes.length === 1 ? '1 mesa' : `${pendientes.length} mesas`}</p>}
        </div>
        {s.sinMesas !== undefined && s.mesas.length === 0 ? (
          <p className="mt-3 text-[0.9375rem] text-pretty text-suave">{s.sinMesas}</p>
        ) : s.mesas.length === 0 ? (
          <p className="mt-3 text-[0.9375rem] text-pretty text-suave">
            <span className="font-medium text-tinta">Todavía no hay mesas.</span>
            {arma && ' Se añaden en «Editar».'}
          </p>
        ) : pendientes.length === 0 ? (
          // Vacío que enseña: qué es esta lista y cómo se empieza.
          <p className="mt-3 text-[0.9375rem] text-pretty text-suave">
            <span className="font-medium text-tinta">Todo al día.</span> Aquí sale la mesa que llama, la comida lista y las cuentas por llevar. Para sentar gente, toca una mesa libre en el plano.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-raya">
            {pendientes.slice(0, CABEN_PENDIENTES).map(({ mesa: m, que, ademas, cuando, icono, urge }) => (
              <li key={m.n}>
                <button type="button" onClick={() => alElegir(m)} className="a-fila-toca press -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-control px-2 py-3 text-left outline-offset-2">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-hundido text-[0.9375rem] font-medium tabular-nums">
                    {m.nombre ? iniciales(m.nombre) : m.n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.9375rem] font-medium text-pretty">
                      <span className="sr-only">{nombreDeMesa(m.n)}: </span>
                      {que}
                    </span>
                    {ademas.map((una) => (
                      <span key={una} className="block text-[0.9375rem] text-pretty">
                        <span className="sr-only">. </span>
                        {una}
                      </span>
                    ))}
                    <span className="a-etiqueta block tabular-nums">
                      {m.nombre && <>{m.nombre} · </>}
                      {!MESEROS[m.mesero].nadie && <>{MESEROS[m.mesero].corto} · </>}
                      {zonas()[m.zona].nombre.toLowerCase()}
                      {cuando ? ` · ${cuando}` : ''}
                    </span>
                  </span>
                  <Ico icon={icono} size={18} className={cx('shrink-0', urge ? 'text-[var(--a-alerta-texto)]' : 'text-suave')} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {pendientes.length > CABEN_PENDIENTES && <p className="a-etiqueta mt-2 tabular-nums">Y {pendientes.length - CABEN_PENDIENTES} más en el plano.</p>}
      </Tarjeta>
      {/* Sin mesas no hay nada que contar ni que reservar. */}
      {s.mesas.length > 0 && (
        <Tarjeta i={3} className="p-6 sm:p-7">
          <h2 className="a-etiqueta">Salón ahora</h2>
          <div className="mt-4 flex items-center gap-6">
            <AnilloMesas className="w-[6.5rem] shrink-0" mesas={s.mesas} etiqueta={`${sentadas.length} de ${s.mesas.length} mesas ocupadas`}>
              <p className="a-cifra text-[1.625rem]">{sentadas.length}</p>
              <p className="a-etiqueta">de {s.mesas.length}</p>
            </AnilloMesas>
            <dl className="grid gap-4">
              <Dato nombre="Comensales">
                <span className="tabular-nums">
                  {comensales} de {lugares} lugares
                </span>
              </Dato>
              <Dato nombre="Libres">
                <span className="tabular-nums">{libres === 1 ? '1 mesa' : `${libres} mesas`}</span>
              </Dato>
            </dl>
          </div>
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-raya pt-5">
            <h3 className="a-etiqueta">Reservas de esta noche</h3>
            <Boton tono="secundario" talla="chico" antes={Calendar03Icon} onClick={alReservar} aria-haspopup="dialog">
              Nueva
            </Boton>
          </div>
          <EnLinea />
          {reservas.length === 0 ? (
            <NingunaApartada />
          ) : (
            <ul className="mt-2 grid gap-1">
              {reservas.map((m) => (
                <li key={m.n}>
                  <button type="button" onClick={() => alElegir(m)} className="a-fila-toca press -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-baseline gap-3 rounded-control px-2 py-1.5 text-left text-[0.875rem] outline-offset-2">
                    <span className="font-medium tabular-nums">{m.reserva!.hora}</span>
                    <span className="min-w-0 flex-1 truncate">{m.reserva!.nombre}</span>
                    <span className="text-suave tabular-nums">
                      {m.reserva!.personas}
                      {m.nombre ? ` · ${m.nombre}` : <> · mesa {m.n}</>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      )}
    </>
  )
}

/**
 * La mudanza, dicha sobre el plano: quién se mueve y qué hay que tocar. Mientras está, sólo quedan encendidas las
 * mesas que pueden recibir. Se pliega en su sitio al terminar (o al cancelar, también con Esc).
 */
const SIN_DESTINOS: readonly Mesa[] = []

/** Hasta cuántos destinos se nombran en la banda: más que eso, se leen mejor en el plano. */
const DESTINOS_A_LA_MANO = 5

function BandaMudanza({ mudanza, mesas, caben, destinos, enviando, alElegir, alCancelar }: { mudanza: Mudanza | null; mesas: readonly Mesa[]; caben: number; /** Las mesas que pueden recibirla. */ destinos: readonly Mesa[]; alElegir: (m: Mesa) => void; alCancelar: () => void; /** Ya se tocó una y el servidor todavía no contesta. */ enviando: boolean }) {
  const hay = destinos.length
  // Conserva lo último que dijo mientras se pliega, para no vaciarse a media salida.
  const reserva = mudanza?.que === 'reserva' ? mesas.find((x) => x.n === mudanza.de)?.reserva : undefined
  const dice = mudanza
    ? {
        quien: mudanza.que === 'espera' ? `${mudanza.grupo.nombre}, ${personas(caben)}.` : mudanza.que === 'reserva' ? `La reserva de ${reserva?.nombre ?? laMesa(mudanza.de)} cambia de mesa.` : `${LaMesa(mudanza.de)} se muda.`,
        que: mudanza.que === 'espera' && hay > 0 ? `Toca la mesa donde se sientan: quedan encendidas donde caben ${caben}.` : hay === 0 ? `Ahora no hay otra mesa libre donde quepan ${caben}.` : mudanza.que === 'reserva' ? `Toca la mesa libre que se le guarda: quedan encendidas donde caben ${caben}.` : 'Toca la mesa libre a la que va: su cuenta y lo que tiene en cocina se van con ella.',
        icono: mudanza.que === 'espera' ? UserMultipleIcon : mudanza.que === 'reserva' ? Calendar03Icon : ArrowDataTransferHorizontalIcon,
      }
    : null
  const ultima = useRef(dice)
  if (dice) ultima.current = dice
  const m = dice ?? ultima.current
  useEffect(() => {
    if (!mudanza) return
    // Esc lo comparten la guía y el panel: el primero que lo atiende lo marca y los demás lo dejan pasar.
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.key !== 'Escape') return
      e.preventDefault()
      alCancelar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [mudanza, alCancelar])
  return (
    <div data-abierto={mudanza ? '' : undefined}>
      {/* La región viva, fuera de lo inerte y siempre montada: lo que cambia es su texto. */}
      <p role="status" className="sr-only">
        {dice ? `${dice.quien} ${dice.que}` : ''}
      </p>
      <div className="a-dobla" inert={!mudanza}>
        <div>
          <div className="a-mudanza mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-control bg-hundido py-3 pr-3 pl-4">
            <Ico icon={m?.icono ?? ArrowDataTransferHorizontalIcon} size={20} className="shrink-0 text-suave" />
            <p aria-hidden className="min-w-0 flex-1 basis-[14rem] text-[0.9375rem] text-pretty">
              {m && (
                <>
                  <span className="font-medium">{m.quien}</span> <span className="text-suave">{m.que}</span>
                </>
              )}
            </p>
            {/* Las que la reciben, a la mano: en el teléfono el plano es largo y la mesa libre puede quedar lejos.
                En el teléfono «Cancelar» va después de ellas; de ahí para arriba la lista baja a su renglón y
                «Cancelar» se queda junto al texto. */}
            {hay > 0 && hay <= DESTINOS_A_LA_MANO && (
              <ul className="flex w-full flex-wrap gap-2 sm:order-last" aria-label="Mesas que la reciben">
                {destinos.map((d) => (
                  <li key={d.n}>
                    <Boton tono="secundario" talla="chico" data-sonido="ninguno" onClick={() => alElegir(d)}>
                      {nombreDeMesa(d.n)} <span className="font-normal text-suave">· {zonas()[d.zona].nombre.toLowerCase()}, para {d.sillas}</span>
                    </Boton>
                  </li>
                ))}
              </ul>
            )}
            <Boton tono="fantasma" talla="chico" cargando={enviando} onClick={alCancelar}>
              Cancelar
            </Boton>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Mesas() {
  const s = useSalon()
  const persona = usePersona()
  const [elegido, setFiltro] = useState<Filtro>('todo')
  const suelo = usePisoDeMesas()
  const variosPisos = suelo.pisos.length > 1
  const filtros = useMemo(() => filtrosDe(suelo.secciones), [suelo.secciones])
  // Con varios pisos se elige el piso, no la zona. Si la zona que se miraba ya no está, se ven todas.
  const filtro = variosPisos || !suelo.secciones.some((x) => x.id === elegido) ? 'todo' : elegido
  const [elegida, setElegida] = useState<number | null>(null)
  // La mesa que se abre desde otro lado (la cola, un aviso, su QR) trae su piso.
  const { pisoDe } = suelo
  const pisoDeElegida = elegida === null ? undefined : pisoDe(elegida)
  useEffect(() => ponerPiso(pisoDeElegida), [elegida, pisoDeElegida])
  const enElPiso = variosPisos ? s.mesas.filter((m) => pisoDe(m.n) === suelo.piso) : s.mesas
  /** Cuántas piden algo en cada piso que no se ve. */
  const piden = suelo.pisos.map((p) => (p.id === suelo.piso ? 0 : cuantasPiden(s.mesas.filter((m) => pisoDe(m.n) === p.id))))
  const riel = useRiel(variosPisos ? suelo.piso : undefined, piden.join())
  const [resalta, setResalta] = useState<EstadoMesa | null>(null)
  const { leyendaMesas: leyenda } = usePrefs()
  // En pantallas anchas el detalle vive junto al plano; en las demás sale en una hoja.
  const ancha = useMedia('(min-width: 1280px)')
  const mesa = elegida === null ? null : (s.mesas.find((m) => m.n === elegida) ?? null)
  // La hoja conserva la última mesa mientras se cierra, para no vaciarse a media salida.
  const ultima = useRef<Mesa | null>(null)
  if (mesa) ultima.current = mesa
  const enHoja = mesa ?? ultima.current
  const libres = s.mesas.filter((m) => m.estado === 'libre').length

  // Mudanza: se elige el destino tocando su mesa en el plano (lo más directo: el plano ya dice cuáles están libres).
  const [mudanza, setMudanza] = useState<Mudanza | null>(null)
  const plano = useRef<HTMLDivElement>(null)
  const seMuda = mudanza ? s.mesas.find((m) => m.n === mudanza.de) : undefined
  // Sólo donde quepan: los que están sentados, o los que vienen en la reserva.
  const caben = mudanza?.que === 'espera' ? mudanza.grupo.personas : mudanza?.que === 'cuenta' ? (seMuda?.comensales ?? 0) : (seMuda?.reserva?.personas ?? 0)
  /** Las que a esa hora ya tienen otra reserva en línea. */
  const estorba = mudanza?.que === 'reserva' && seMuda?.reserva ? estorbosEnLinea(seMuda.reserva.hora, caben, seMuda.reserva.enLinea) : null
  const recibe = (m: Mesa) => (mudanza?.que === 'cuenta' ? recibeCuenta(m) : m.estado === 'libre' && !estorba?.(m.n)) && m.sillas >= caben
  const empezarMudanza = (m: Mudanza) => {
    exigir(m.que === 'cuenta' ? 'moverCuenta' : m.que === 'espera' ? 'sentarEspera' : 'moverReserva')
    setMudanza(m)
    setFiltro('todo')
    setResalta(null)
    // En hoja, la hoja se quita de enmedio para que se vea el plano.
    if (!ancha) setElegida(null)
    requestAnimationFrame(() => plano.current?.scrollIntoView({ block: 'nearest', behavior: seMueve() ? 'smooth' : 'auto' }))
  }
  const cancelarMudanza = useCallback(() => setMudanza(null), [])
  const enCamino = [useGesto('mesaEnLinea', seMuda?.reserva?.enLinea ?? ''), useGesto('moverCuenta', String(mudanza?.de ?? '')), useGesto('moverReserva', String(mudanza?.de ?? '')), useGesto('sentarEspera', mudanza?.que === 'espera' ? mudanza.grupo.id : '')]
  const seEstaMudando = enCamino.some((g) => g?.fase === 'enviando')
  const mudar = (m: Mesa) => {
    // La primera que se tocó sigue en camino: otra mesa no la cambia a media respuesta.
    if (!mudanza || seEstaMudando) return
    const { de, que } = mudanza
    const termina = () => setMudanza((x) => (x === mudanza ? null : x))
    if (m.n === de) return setMudanza(null)
    if (!recibe(m)) return
    if (mudanza.que === 'espera') {
      const { grupo } = mudanza
      despues(sentarEspera(grupo.id, m.n), () => {
        momento('abrirMesa')
        termina()
        if (ancha) setElegida(m.n)
        // Con el motor, a nombre de quién quedó lo dijo el servidor al abrirla.
        const lleva = MESEROS[(MOTOR ? sesion().mesas.find((x) => x.n === m.n) : m)?.mesero ?? -1]
        avisar({
          titulo: `${grupo.nombre}, en ${laMesa(m.n)}`,
          detalle: `${personas(grupo.personas)}${!lleva || lleva.nadie ? '' : ` con ${lleva.corto}`}`,
          icono: Table01Icon,
          accion: { texto: 'Deshacer', alHacer: () => void regresarALaEspera(m, grupo) },
        })
      })
      return
    }
    if (que === 'cuenta') {
      despues(moverCuenta(de, m.n), () => {
        momento('mudanza')
        termina()
        if (ancha) setElegida(m.n)
        avisar({
          titulo: `${LaMesa(de)} se mudó a ${la(m.n)}`,
          detalle: `Su cuenta va con ella. ${La(de)} queda por limpiar`,
          icono: ArrowDataTransferHorizontalIcon,
          accion: {
            texto: 'Deshacer',
            alHacer: () =>
              despues(
                moverCuenta(m.n, de),
                () => {
                  // De regreso a su mesa; la que probaron queda libre, como estaba. Con el motor la libera el mismo regreso.
                  if (!MOTOR) limpiarMesa(m.n)
                  setElegida((n) => (n === m.n ? de : n))
                },
                () => avisar({ titulo: 'Ya no se puede deshacer', detalle: `${LaMesa(de)} ya se ocupó`, tono: 'alerta' }),
              ),
          },
        })
      })
    } else {
      const reserva = s.mesas.find((x) => x.n === de)?.reserva
      const mueve = (desde: number, a: number) => (typeof __MOTOR__ !== 'undefined' && __MOTOR__ && reserva?.enLinea ? mueveEnElMotor(reserva.enLinea, a) : moverReserva(desde, a))
      despues(mueve(de, m.n), () => {
        momento('reserva')
        termina()
        if (ancha) setElegida(m.n)
        avisar({
          titulo: `La reserva pasó a ${laMesa(m.n)}`,
          detalle: reserva ? `${reserva.nombre}, ${reserva.hora}` : undefined,
          icono: Calendar03Icon,
          accion: {
            texto: 'Deshacer',
            alHacer: () => despues(mueve(m.n, de), () => setElegida((n) => (n === m.n ? de : n))),
          },
        })
      })
    }
  }
  const [esperan, setEsperan] = useState(false)
  // Unir: arrastrando una sobre otra o desde «⋯». Si las dos ya consumieron, primero se pregunta.
  const [juntan, setJuntan] = useState<{ queda: number; suma: number } | null>(null)
  const unir = (una: number, otra: number, juntarCuentas = false) => {
    exigir('unirMesas')
    despues(unirMesas(una, otra, { juntarCuentas }), (hecho) => {
      if (!hecho.ok && hecho.cuentas) return setJuntan(hecho.cuentas)
      setJuntan(null)
      if (!hecho.ok) return void avisar({ titulo: 'No se pueden unir', detalle: hecho.porque, tono: 'alerta' })
      const eran = grupoDe(s.mesas, hecho.principal)
      const [nueva] = hecho.nuevas
      // Con el motor, separar suelta a todas y la que traía gente se queda en la cuenta: sólo se deshace un par con una que estaba libre.
      const seSepara = !MOTOR || (eran.length === 1 && !hecho.juntan.length)
      momento('unir')
      if (ancha) setElegida(hecho.principal)
      avisar({
        titulo: `Mesas ${enLista([...eran, nueva].map(sola))} unidas`,
        detalle: `Comparten la cuenta de ${laMesa(hecho.principal)}`,
        icono: Link01Icon,
        // Dos cuentas ya juntas no se vuelven a partir. Lo demás regresa a como estaba, con las que ya iban unidas.
        ...(!juntarCuentas && seSepara && { accion: { texto: 'Deshacer', alHacer: () => deshacerUnion(s, hecho.principal, nueva) } }),
      })
    })
  }
  const alElegir = (m: Mesa) => (mudanza ? mudar(m) : setElegida((n) => (n === m.n ? null : m.n)))

  // Al cerrar el detalle, el foco vuelve a su mesa en el plano (la que se ve: el plano o las filas del teléfono).
  const volverALaMesa = (n: number) =>
    Array.from(plano.current?.querySelectorAll<HTMLElement>(`[data-mesa="${n}"]`) ?? [])
      .find((b) => b.getClientRects().length > 0)
      ?.focus()

  // Abrir la mesa, sentar la reserva o ir a la otra mesa rehacen el panel (su `key`) y el botón tocado desaparece:
  // si el foco se quedó sin dónde estar, va al título del panel.
  const tituloPanel = useRef<HTMLHeadingElement>(null)
  const cuerpoHoja = useRef<HTMLDivElement>(null)
  const clavePanel = mesa ? `${mesa.n}-${claveDe(mesa)}` : null
  const claveVista = useRef(clavePanel)
  useEffect(() => {
    const habia = claveVista.current
    claveVista.current = clavePanel
    if (!habia || !clavePanel || habia === clavePanel) return
    const a = document.activeElement
    if (a && a !== document.body && a.isConnected) return
    const t = ancha ? tituloPanel.current : cuerpoHoja.current?.closest('dialog')?.querySelector('h2')
    if (!t) return
    if (!t.hasAttribute('tabindex')) t.tabIndex = -1
    t.focus({ preventScroll: true })
  }, [clavePanel, ancha])

  // Reservar: desde una mesa libre (ya puesta) o desde «Nueva», eligiéndola en la hoja.
  const [reservando, setReservando] = useState<{ mesa: number | null } | null>(null)
  const reservar = (n: number | null) => {
    exigir('reservarMesa')
    setReservando({ mesa: n })
  }
  const mesaReserva = useRef<number | null>(null)
  if (reservando) mesaReserva.current = reservando.mesa

  // Una mesa pedida desde fuera (el QR leído con la cámara del teléfono, un aviso tocado, el lector): se abre.
  const pedida = useMesaPedida()
  useEffect(() => {
    if (pedida === null) return
    const n = tomarMesaPedida()
    if (n === null) return
    setFiltro('todo')
    setElegida(n)
  }, [pedida])
  // El lector de QR de las mesas, donde hay cámara (site/capacidades.ts).
  const [conLector, setConLector] = useState(false)
  useEffect(() => {
    let vivo = true
    if (capacidades().qr !== null) void hayCamara().then((v) => vivo && setConLector(v))
    return () => void (vivo = false)
  }, [])
  const [leyendo, setLeyendo] = useState(false)
  const leido = (texto: string) => {
    const n = mesaDelCodigo(texto)
    if (n === null || !s.mesas.some((m) => m.n === n)) return 'Ese código no es de una mesa de aquí. Prueba con otro.'
    setLeyendo(false)
    setFiltro('todo')
    setElegida(n)
    momento('opcion')
  }

  return (
    <>
      {/* Orden de llegada (ui/construir.ts): el plano y su título primero, luego el resumen de la mesa. */}
      <Suelta i={0} className="sl-cabecera flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-4 pb-6 sm:pt-8 sm:pb-8">
        <div>
          <p className="a-etiqueta tabular-nums">
            {AHORA.texto}
            {s.mesas.length > 0 && <> · {libres === 1 ? '1 mesa libre' : `${libres} mesas libres`}</>}
          </p>
          <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Mapa de mesas</h1>
        </div>
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          {conLector && (
            <Boton tono="secundario" antes={QrCodeIcon} onClick={() => setLeyendo(true)} aria-haspopup="dialog" className="sl-escanear">
              <span className="sl-escanear-dicho">Escanear</span>
            </Boton>
          )}
          {s.mesas.length > 0 && (
            <Boton tono="secundario" antes={UserMultipleIcon} onClick={() => setEsperan(true)} aria-haspopup="dialog" className="sl-espera" aria-label={s.espera?.length ? `Lista de espera: ${s.espera.length}` : 'Lista de espera'}>
              {/* Donde no cabe, sólo el ícono y cuántos: el mapa no baja (styles/partes/mesas-unir.css). */}
              <span className="sl-espera-dicho">Espera</span>
              {!!s.espera?.length && (
                <span key={s.espera.length} className="a-brinca inline-block tabular-nums">
                  {s.espera.length}
                </span>
              )}
            </Boton>
          )}
          {leyenda === 'menu' && <LeyendaMenu mesas={s.mesas} resalta={resalta} alResaltar={setResalta} />}
          {/* Aquí se arma el salón: sólo dueña y gerencia. */}
          {armaElMapa(persona?.rol) && (
            <BotonEnlace a="mapa-de-mesas" tono="secundario" antes={PencilEdit02Icon} className="sl-editar">
              <span className="sl-editar-dicho">Editar</span>
            </BotonEnlace>
          )}
          {variosPisos ? (
            <span ref={riel} className="sl-pestanas-riel max-w-full">
              <Segmentado
                etiqueta="Piso"
                opciones={suelo.pisos.map((p, i) => ({ value: p.id, label: conPendientes(p.nombre, piden[i]) }))}
                valor={suelo.piso ?? ''}
                alCambiar={(id) => {
                  ponerPiso(id)
                  if (!mudanza) setElegida(null)
                }}
                talla="md"
              />
            </span>
          ) : (
            <Segmentado etiqueta="Zona" opciones={filtros} valor={filtro} alCambiar={setFiltro} talla="md" />
          )}
        </div>
      </Suelta>

      <div className="grid items-start gap-4 xl:grid-cols-12">
        <Tarjeta i={0} hueco="xl:col-span-8" className="p-5 sm:p-7">
          <div ref={plano} className="g-plano scroll-mt-24">
            <BandaMudanza mudanza={mudanza} mesas={s.mesas} caben={caben} destinos={mudanza ? s.mesas.filter((m) => m.n !== mudanza.de && recibe(m)) : SIN_DESTINOS} enviando={seEstaMudando} alElegir={mudar} alCancelar={cancelarMudanza} />
            <Plano mesas={enElPiso} suelo={suelo} filtro={filtro} resalta={resalta} elegida={mudanza ? mudanza.de : elegida} puede={mudanza ? (m) => m.n === mudanza.de || recibe(m) : undefined} alElegir={alElegir} consumo={(n) => brutoDe(s, n)} alUnir={mudanza ? undefined : unir} />
          </div>
          {leyenda === 'plegable' && <LeyendaPlegable mesas={s.mesas} resalta={resalta} alResaltar={setResalta} />}
        </Tarjeta>

        <div className="grid gap-4 md:max-xl:grid-cols-2 xl:col-span-4">
          {ancha && mesa ? (
            <Tarjeta key={mesa.n} i={1} silueta={false} className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 ref={tituloPanel} tabIndex={-1} className="text-[2rem] leading-none font-light tracking-[-0.035em] rounded-control outline-offset-4">
                    {nombreDeMesa(mesa.n)}
                  </h2>
                  <p className="a-etiqueta mt-2">{subtitulo(mesa)}</p>
                </div>
                <button
                  type="button"
                  className="a-redondo"
                  aria-label="Cerrar el detalle de la mesa"
                  onClick={() => {
                    volverALaMesa(mesa.n)
                    setElegida(null)
                  }}
                >
                  <Ico icon={Cancel01Icon} size={18} />
                </button>
              </div>
              <div className="mt-6">
                <Detalle key={`${mesa.n}-${claveDe(mesa)}`} mesa={mesa} s={s} irA={setElegida} alMudar={empezarMudanza} alUnir={unir} alReservar={reservar} />
              </div>
            </Tarjeta>
          ) : (
            <Resumen s={s} alElegir={alElegir} alReservar={() => reservar(null)} />
          )}
        </div>
      </div>

      {!ancha && (
        <Hoja abierta={mesa !== null} alCerrar={() => setElegida(null)} lado="derecha" titulo={enHoja ? nombreDeMesa(enHoja.n) : 'Mesa'} nota={enHoja ? subtitulo(enHoja) : undefined}>
          {/* `contents`: no cambia el acomodo; sólo da con qué encontrar el título de la hoja. */}
          <div ref={cuerpoHoja} className="contents">
            {enHoja && <Detalle key={`${enHoja.n}-${claveDe(enHoja)}`} mesa={enHoja} s={s} alTerminar={() => setElegida(null)} irA={setElegida} alMudar={empezarMudanza} alUnir={unir} alReservar={reservar} />}
          </div>
        </Hoja>
      )}
      {/* Al guardar desde una hoja, la del detalle también se cierra: el aviso trae «Deshacer» y tiene que responder. */}
      <HojaEspera
        abierta={esperan}
        alCerrar={() => setEsperan(false)}
        alSentar={(grupo) => {
          setEsperan(false)
          empezarMudanza({ de: 0, que: 'espera', grupo })
        }}
      />
      <JuntarCuentas par={juntan} alCerrar={() => setJuntan(null)} alJuntar={() => juntan && unir(juntan.suma, juntan.queda, true)} />
      <HojaReserva abierta={reservando !== null} alCerrar={() => setReservando(null)} mesa={mesaReserva.current} alGuardar={(n) => setElegida(ancha ? n : null)} />
      {conLector && <LectorQr abierto={leyendo} alCerrar={() => setLeyendo(false)} alLeer={leido} titulo="Escanear una mesa" nota="Apunta al QR de la mesa: se abre aquí mismo." />}
    </>
  )
}
