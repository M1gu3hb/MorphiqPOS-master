import { Alert02Icon, FilterHorizontalIcon, PlayIcon, Tick02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type MouseEvent } from 'react'

import { enCocina, nombreDePieza, porVer, reloj, urgenciaDe, type Comanda, type Pieza, type Urgencia } from '~/data/cocina'
import { COCINA } from '~/data/restaurante'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { enCarta, useCarta } from '~/site/carta'
import { deQuien as deQuienEs, paraCuando, quienAtiende } from '~/site/comanda-dice'
import { usePantallaEncendida } from '~/site/despierta'
import { laEstacion, useEstaciones } from '~/site/estaciones'
import { pedidoDe, usePedidoDe } from '~/site/llevar'
import { enPapeles, ponerMia, TODO, useMia, type Orden } from '~/site/mi-estacion'
import { usePrefs } from '~/site/prefs'
import { laMesa } from '~/site/nombres'
import { alternarPieza, darseEnterado, nombreDeMesa, regresarComanda, restaurarComanda, sacarComanda, sesion, terminarPiezas, tomarComanda, useSesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'
import { cx, Ico, useMedia, vars } from '~/ui/base'
import { Cifra, Matriz } from '~/ui/cifra'
import { HojaAgotados } from '~/ui/cocina/agotados'
import { Boton, Segmentado } from '~/ui/controles'
import { Estado } from '~/ui/estado'
import { useEstirar } from '~/ui/estirar'
import { EnPalabras } from '~/ui/mesa'
import { Menu, MenuBoton, MenuCasilla, MenuGrupo, MenuGrupoRadio, MenuLista, MenuRadio, MenuRaya, MenuRotulo } from '~/ui/menus'
import { BolsaMini } from '~/ui/llevar/mini'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { Estacion } from './piezas/estacion'
import { useSalenSolas } from './piezas/estacion-estado'

// Cocina: lo que se lee a dos metros. Cada comanda es una ficha con su reloj en matriz de puntos, que
// pasa de verde a ámbar a rojo según la meta; las piezas se tachan con un toque y la ficha sale entera.
// Con el filtro, cada estación ve sólo lo suyo, y el aparato recuerda cuál es (site/mi-estacion.ts). Si en Configuración → Cocina
// se prende la vista por estación, la suya se ve en papeles con su pase (piezas/estacion.tsx).
//
// Lo que se toca aquí es la vuelta de quien mandó la comanda (ronda 5, site/idavuelta.ts): una comanda llega
// «nueva»; al empezarla (o al tachar su primera pieza) el mesero ve «En preparación»; cada pieza tachada avanza
// su recorrido, y «Sale» la deja en el pase: «Lista para servir». Las que entran las manda el resto del salón
// (site/cocina-simulada.ts) o quien toma la orden en este aparato.

/** «todo» o el id de una estación. */
type Filtro = string

const ORDENES: { value: Orden; label: string; corto: string }[] = [
  { value: 'viejas', label: 'Más viejas primero', corto: 'Viejas primero' },
  { value: 'nuevas', label: 'Más nuevas primero', corto: 'Nuevas primero' },
  { value: 'mesa', label: 'Por número de mesa', corto: 'Por mesa' },
]
const ORDENAR: Record<Orden, (a: Comanda, b: Comanda) => number> = {
  viejas: (a, b) => a.entro - b.entro,
  nuevas: (a, b) => b.entro - a.entro,
  mesa: (a, b) => a.mesa - b.mesa || a.entro - b.entro,
}

/** Cuántas estaciones caben a la vista, además de «Todo». */
const BOTONES = 4

const TEXTO: Record<Urgencia, string> = { bien: 'En tiempo', alerta: 'Apurar', mal: 'Atrasada' }
const COLOR: Record<Urgencia, string> = { bien: 'text-bien', alerta: 'text-alerta', mal: 'text-mal' }
const piezasDe = (n: number) => (n === 1 ? '1 pieza' : `${n} piezas`)
const comandasDe = (n: number) => (n === 1 ? 'comanda' : 'comandas')

const deQuien = (c: Comanda) => {
  const nombre = (c.bolsa ?? pedidoDe(c.mesa))?.nombre
  return nombre ? `La bolsa de ${nombre}` : (c.lugar ?? nombreDeMesa(c.mesa))
}
function avisarQueSale(antes: Comanda, segundos: number, tarde: boolean, deshacer: () => void) {
  avisar({
    titulo: `${deQuien(antes)} sale de cocina`,
    detalle: `${piezasDe(antes.piezas.reduce((n, p) => n + p.cantidad, 0))} en ${reloj(segundos)}`,
    tono: tarde ? 'alerta' : 'bien',
    icono: Tick02Icon,
    // Con el motor, lo de una mesa que ya pagó se da por servido al terminarse, y eso ya no regresa.
    accion: MOTOR && antes.alCobrar ? undefined : { texto: 'Deshacer', alHacer: deshacer },
  })
}
/** Regresa lo que se terminó de un toque, aunque la mesa ya haya salido. Si ya se sirvió, no. */
function regresarPiezas(comanda: string, piezas: readonly string[]) {
  const hoy = sesion().cocina.find((c) => c.id === comanda)
  if (!hoy || hoy.servida) return
  // Con el motor basta regresar lo suyo: con algo pendiente, la mesa vuelve sola.
  if (hoy.salio && !MOTOR) regresarComanda(comanda)
  for (const p of hoy.piezas) if (p.hecha && piezas.includes(p.id)) alternarPieza(comanda, p.id)
}

/** La hora, que avanza cada segundo. */
function useAhora() {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setT(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return t
}

function Ficha({ c, ahora, filtro, i, alTerminar }: { c: Comanda; ahora: number; filtro: Filtro; i: number; /** Se terminó algo desde una estación. */ alTerminar: (id: string, piezas: readonly string[]) => void }) {
  const pedido = usePedidoDe(c.mesa)
  const llevar = c.bolsa ?? pedido
  const segundos = Math.max(0, Math.floor((ahora - c.entro) / 1000))
  const cocina = useEstaciones()
  const urgencia = urgenciaDe(segundos, cocina)
  const mias = c.piezas.filter((p) => !p.enterada && (filtro === TODO || p.estacion === filtro))
  const hechas = mias.filter((p) => p.hecha).length
  const completa = hechas === mias.length
  const total = mias.reduce((s, p) => s + p.cantidad, 0)
  // Las alergias van arriba, en grande: se leen a dos metros antes que cualquier platillo.
  const alergias = [...new Set(mias.filter((p) => p.cantidad > 0 && /alergi/i.test(p.detalle)).map((p) => p.detalle))]
  /** Llegó y nadie la ha tomado. */
  const nueva = !c.vista

  const piezasUl = useRef<HTMLUListElement>(null)
  // Las piezas que se filtran por estación se pliegan y la ficha se estira o encoge con ellas.
  const estiraPiezas = useEstirar(piezasUl, mias.map((p) => p.id).join())

  const tachar = (p: Pieza, desde: HTMLElement) => {
    if (!p.hecha) {
      momento('tachar', { desde })
      // Con el motor, la mesa que queda completa ya salió: también desde «Todo» se va sola.
      if (filtro !== TODO || MOTOR) alTerminar(c.id, [p.id])
    }
    alternarPieza(c.id, p.id)
  }
  const enterarse = (p: Pieza, desde: HTMLElement) => {
    momento('opcion', { desde })
    // El renglón se va: el foco se queda en su ficha.
    desde.closest<HTMLElement>('[data-comanda]')?.focus({ preventScroll: true })
    darseEnterado(c.id, p.id)
  }
  const sale = (e: MouseEvent<HTMLButtonElement>) => {
    if (filtro !== 'todo') {
      momento('tachar', { desde: e.currentTarget })
      const estas = mias.filter((p) => !p.hecha)
      const ids = estas.map((p) => p.id)
      terminarPiezas(c.id, ids)
      alTerminar(c.id, ids)
      return avisar({
        titulo: `${laEstacion(filtro).nombre} terminó · ${deQuien(c)}`,
        detalle: piezasDe(estas.reduce((n, p) => n + p.cantidad, 0)),
        tono: 'bien',
        icono: Tick02Icon,
        accion: { texto: 'Deshacer', alHacer: () => regresarPiezas(c.id, ids) },
      })
    }
    momento('comandaLista', { desde: e.currentTarget })
    // La ficha desaparece con su botón: el foco pasa a la ficha vecina (a la ficha, no a su botón,
    // para que un segundo Enter no saque otra comanda sin querer).
    const ficha = e.currentTarget.closest('li')
    const vecina = (ficha?.nextElementSibling ?? ficha?.previousElementSibling) as HTMLElement | null
    requestAnimationFrame(() => (vecina ?? document.getElementById('contenido'))?.focus({ preventScroll: true }))
    // Con lo cancelado a la vista, sacarla es darse por enterado.
    if (MOTOR) for (const p of c.piezas) if (porVer(p)) darseEnterado(c.id, p.id)
    sacarComanda(c.id)
    // Deshacer la regresa a la tabla tal cual estaba (sus piezas sin tachar siguen sin tachar).
    avisarQueSale(c, segundos, urgencia === 'mal', () => void restaurarComanda(c))
  }

  return (
    <li data-e={c.id} data-comanda={c.id} tabIndex={-1} aria-label={`Comanda ${nueva ? 'nueva ' : ''}${llevar ? `para llevar de ${llevar.nombre || nombreDeMesa(c.mesa)}` : `de ${laMesa(c.mesa)}`}`} className="min-w-0 rounded-ficha outline-offset-2">
      <Tarjeta i={i} talla="ficha" silueta={false} hueco="h-full" className={cx('flex h-full flex-col p-3.5 transition-[background-color,box-shadow] duration-200 ease-out', filtro !== 'todo' && completa && 'a-comanda-atras')}>
        {/* Nueva: el canto de la ficha se enciende hasta que alguien la toma. */}
        <span aria-hidden className="a-ficha-luz" data-nueva={nueva ? '' : undefined} />
        <header className="flex items-start justify-between gap-3 px-1.5 pt-1.5">
          {llevar && <BolsaMini pedido={llevar} ancho={54} className="b-cocina-bolsa" />}
          <div className="min-w-0 flex-1">
            <h2 className={cx('leading-none font-light tracking-[-0.03em]', llevar ? 'b-cocina-nombre' : 'text-[1.625rem]')}>{llevar ? llevar.nombre || nombreDeMesa(c.mesa) : c.lugar ? c.lugar : /^Mesa \d+$/.test(nombreDeMesa(c.mesa)) ? nombreDeMesa(c.mesa) : <EnPalabras de={nombreDeMesa(c.mesa)} />}</h2>
            <p className="a-etiqueta mt-1.5 truncate">{llevar ? `Para llevar · ${paraCuando(llevar)}` : [quienAtiende(c), piezasDe(total)].filter(Boolean).join(' · ')}</p>
          </div>
          <div className={cx('shrink-0 text-right', COLOR[urgencia])}>
            <Matriz texto={reloj(segundos)} alto={28} lectura={`Lleva ${Math.floor(segundos / 60)} minutos en cocina`} className="ml-auto" />
            <p className="mt-1.5 flex justify-end">
              <Estado tono={urgencia}>{TEXTO[urgencia]}</Estado>
            </p>
          </div>
        </header>
        <div className="a-tiempo mx-1.5 mt-3" data-urgencia={urgencia} aria-hidden>
          <span style={vars({ '--p': Math.min(1, segundos / (cocina.roja * 60)) })} />
        </div>
        {alergias.map((a) => (
          <p key={a} className="a-ficha-alergia mx-1.5 mt-2.5">
            <Ico icon={Alert02Icon} size={18} stroke={2} />
            <span className="min-w-0 text-pretty">{a}</span>
          </p>
        ))}
        <ul ref={piezasUl} {...estiraPiezas} className="mt-2 grid gap-0.5">
          {mias.map((p) => {
            const alergia = /alergi/i.test(p.detalle)
            // El mesero la canceló entera: se queda a la vista, tachada, hasta que alguien la toca. Con eso se dan por enterados.
            const cancelada = p.cantidad === 0 && !!p.canceladas
            return (
              <li key={p.id} data-e={p.id}>
                <button type="button" className="a-pieza" data-cancelada={cancelada ? '' : undefined} aria-pressed={p.hecha} onClick={(e) => (cancelada ? enterarse(p, e.currentTarget) : tachar(p, e.currentTarget))}>
                  <span className="a-pieza-marca" aria-hidden>
                    <svg viewBox="0 0 16 16" fill="none">
                      <path d="m4 8.4 2.6 2.6L12 5.4" />
                    </svg>
                  </span>
                  <span className="w-7 shrink-0 text-[1.0625rem] font-medium tabular-nums">{cancelada ? p.canceladas : p.cantidad}</span>
                  <span className="min-w-0 flex-1">
                    <span className="a-pieza-nombre block text-[0.9375rem] leading-snug font-medium text-pretty">{nombreDePieza(p)}</span>
                    {p.detalle && <span className={cx('mt-0.5 block text-[0.8125rem] leading-snug text-pretty', alergia ? 'font-medium text-mal' : 'text-suave')}>{p.detalle}</span>}
                    {!!p.canceladas && <span className="a-cambia mt-0.5 block text-[0.8125rem] leading-snug font-medium text-mal">{cancelada ? (p.quito ? `${p.quito} lo canceló: no se prepara` : 'Cancelado: no se prepara') : `Cancelaron ${p.canceladas}: ${p.cantidad === 1 ? 'queda 1' : `quedan ${p.cantidad}`}`}</span>}
                    {cancelada && <span className="sr-only">Tócalo para quitarlo de aquí</span>}
                  </span>
                  {filtro === 'todo' && <span className="shrink-0 pt-0.5 text-[0.6875rem] text-tenue">{laEstacion(p.estacion).nombre}</span>}
                </button>
              </li>
            )
          })}
        </ul>
        <footer className="mt-auto flex items-center justify-between gap-3 px-1.5 pt-3 pb-1">
          {/* Sin región viva: lo tachado ya lo dice cada pieza (aria-pressed) y lo nuevo, la cabecera. */}
          <span className="a-etiqueta tabular-nums">
            {nueva ? 'Nueva · sin empezar' : `${hechas} de ${mias.length} listas`}
          </span>
          {nueva ? (
            // Tomarla es contestarle al mesero: desde aquí su comanda dice «En preparación».
            <Boton
              talla="chico"
              antes={PlayIcon}
              data-sonido="ninguno"
              onClick={(e) => {
                momento('empezar', { desde: e.currentTarget })
                tomarComanda(c.id)
              }}
            >
              Empezar
            </Boton>
          ) : (
            <Boton talla="chico" className="g-sale" tono={completa && filtro === 'todo' ? 'primario' : 'secundario'} antes={Tick02Icon} disabled={filtro !== 'todo' && completa} onClick={sale}>
              {filtro === 'todo' ? 'Sale' : completa ? `${laEstacion(filtro).nombre} lista` : 'Todo listo'}
            </Boton>
          )}
        </footer>
      </Tarjeta>
    </li>
  )
}

export default function Cocina() {
  const s = useSesion()
  const ahora = useAhora()
  const cocina = useEstaciones()
  // Qué estación es, en qué orden las ve y si enseña las que salieron se quedan en este aparato: la tableta de la brasa abre en Brasa.
  const { id: elegido, orden, salidas: verSalidas } = useMia()
  const setFiltro = (id: Filtro) => ponerMia({ id })
  const { filtroCocina: filtroPref, pantallaEncendida } = usePrefs()
  // En el teléfono la estación va en el mismo botón que el orden: la cabecera cabe en un tercio de pantalla.
  const telefono = useMedia('(max-width: 639.98px)')
  const [verAgotados, setVerAgotados] = useState(false)
  const carta = enCarta(useCarta())
  const agotados = carta.filter((p) => p.agotado).length
  // La tableta de cocina no se apaga mientras esta pantalla está abierta (con «Todo el turno», la pide el marco).
  usePantallaEncendida(pantallaEncendida === 'cocina')
  const lista = useRef<HTMLUListElement>(null)
  // Las que ya estaban al abrir entran escalonadas; las que llegan después, de inmediato.
  const deInicio = useRef(new Set(s.cocina.map((c) => c.id)))

  // Lo que está en cocina: llegó y no ha salido (lo que va en camino todavía no es de cocina).
  const enCurso = s.cocina.filter(enCocina)
  // Las del negocio y, hasta que acabe lo que tiene, la que se quitó a medio servicio. Si la elegida ya no está, se ve todo.
  const estaciones = [...cocina.estaciones, ...(cocina.quitadas ?? []).filter((q) => enCurso.some((c) => c.piezas.some((p) => p.estacion === q.id && !p.hecha)))].map((e) => e.id)
  const filtro = estaciones.includes(elegido) ? elegido : TODO
  // Con muchas estaciones, los botones ya no caben en la tableta.
  const filtroCocina = telefono || estaciones.length > BOTONES ? 'menu' : filtroPref
  // La que salió al pase y regresa llega como una nueva, de inmediato y entera: no vuelve a hacer fila en la escalera de la entrada.
  for (const id of deInicio.current) if (!enCurso.some((c) => c.id === id)) deInicio.current.delete(id)
  const nuevas = enCurso.filter((c) => !c.vista).length
  const llegaron = !!s.comandasDelMotor?.llegaron
  // Desde una estación, la mesa que se completa sale sola: nadie tiene que volver a «Todo» a tocar «Sale».
  const { tocar, enGracia } = useSalenSolas((c, ultimas) => {
    const segundos = (Date.now() - c.entro) / 1000
    avisarQueSale(c, segundos, urgenciaDe(segundos, cocina) === 'mal', () => regresarPiezas(c.id, ultimas))
  })
  // Lo que esta estación ya terminó pasa atrás de lo que le falta (no mientras se puede regresar con otro toque).
  const yaAcabo = (c: Comanda) => filtro !== TODO && !enGracia(c.id) && c.piezas.every((p) => p.estacion !== filtro || (p.hecha && !porVer(p)))
  const visibles = (filtro === TODO ? enCurso : enCurso.filter((c) => c.piezas.some((p) => p.estacion === filtro && !p.enterada))).sort((a, b) => Number(yaAcabo(a)) - Number(yaAcabo(b)) || ORDENAR[orden](a, b))
  // Orden de llegada (ui/construir.ts): cuántas hay y las atrasadas (0), los filtros (1) y las comandas de la más vieja a la más nueva (1…).
  const antiguedad = [...visibles].sort((a, b) => a.entro - b.entro).map((c) => c.id)
  // El pase: primero las que esperan a su mesero, luego las que ya se llevaron.
  const salieron = s.cocina.filter((c) => c.salio && !c.porVer && c.piezas.some((p) => !p.enterada)).sort((a, b) => Number(!!a.servida) - Number(!!b.servida) || b.salio! - a.salio!)
  // Las fichas que salen se pliegan, las demás se deslizan a su lugar y la rejilla se estira (las nuevas traen su propia entrada).
  const estiraLista = useEstirar(lista, visibles.map((c) => c.id).join(), { entra: false })
  const salidas = useRef<HTMLUListElement>(null)
  const estiraSalidas = useEstirar(salidas, salieron.slice(0, 6).map((c) => c.id).join())

  const urgencias = enCurso.map((c) => urgenciaDe((ahora - c.entro) / 1000, cocina))
  const atrasadas = urgencias.filter((u) => u === 'mal').length
  const porApurar = urgencias.filter((u) => u === 'alerta').length
  const faltan = (e: string) => enCurso.reduce((n, c) => n + c.piezas.reduce((m, p) => m + (!p.hecha && p.estacion === e ? p.cantidad : 0), 0), 0)
  const nombreFiltro = filtro === 'todo' ? 'Todas las estaciones' : laEstacion(filtro).nombre
  const opciones = [
    { value: 'todo' as Filtro, label: 'Todo', 'aria-label': undefined as string | undefined },
    ...estaciones.map((e) => ({
      value: e,
      label: (
        <>
          {laEstacion(e).nombre} <span className="font-normal tabular-nums opacity-80">{faltan(e)}</span>
        </>
      ),
      'aria-label': `${laEstacion(e).nombre}: faltan ${piezasDe(faltan(e))}`,
    })),
  ]

  if (enPapeles(filtro)) return <Estacion id={filtro} cocina={s.cocina} ahora={ahora} opciones={opciones} compacto={telefono || estaciones.length > BOTONES} alCambiar={setFiltro} />

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-2 pt-4 pb-4 sm:gap-y-5 sm:pt-8 sm:pb-6">
        <Suelta i={0} className="min-w-0">
          <p className="a-etiqueta">Cocina</p>
          <h1 className="sr-only">Comandas en curso</h1>
          <div className="mt-1 flex items-end gap-3 sm:gap-4">
            <Cifra valor={enCurso.length} lectura={`${enCurso.length} ${comandasDe(enCurso.length)} en curso`} ya className="-my-[0.07em] text-[3rem] sm:text-[clamp(4rem,8vw,6.5rem)]" />
            <p className="pb-[0.5em] text-[0.9375rem] leading-tight text-suave sm:pb-[0.7em] sm:text-[1.0625rem]">
              {comandasDe(enCurso.length)}
              <br className="max-sm:hidden" /> en curso
            </p>
          </div>
        </Suelta>
        <Suelta i={0} className="min-w-0">
          {/* Lo que pide atención, como palabras en su tono; el promedio, como cifra con su rótulo. Sin fichas. */}
          {/* Lo que se anuncia es sólo el tiempo (atrasadas, por apurar): la comanda nueva ya la anuncia su llegada. */}
          <p role="status" className="sr-only">
            {[atrasadas > 0 && (atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`), porApurar > 0 && `${porApurar} por apurar`].filter(Boolean).join(', ') || 'Todo en tiempo'}
          </p>
          <ul className="flex flex-wrap items-baseline gap-x-5 gap-y-2 lg:justify-end">
            {nuevas > 0 && (
              <li>
                <Estado tono="neutro" talla="grande" vivo>
                  {nuevas === 1 ? '1 nueva' : `${nuevas} nuevas`}
                </Estado>
              </li>
            )}
            {atrasadas > 0 && (
              <li>
                <Estado tono="mal" talla="grande">
                  {atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`}
                </Estado>
              </li>
            )}
            {porApurar > 0 && (
              <li>
                <Estado tono="alerta" talla="grande">
                  {porApurar} por apurar
                </Estado>
              </li>
            )}
            {atrasadas + porApurar === 0 && (!MOTOR || llegaron) && (
              <li>
                <Estado tono="bien" talla="grande">
                  Todo en tiempo
                </Estado>
              </li>
            )}
            {/* El promedio es de ejemplo: el motor todavía no lo manda. */}
            {!MOTOR && (
              <li className="text-[0.9375rem] text-suave max-sm:hidden">
                Promedio de hoy{' '}
                <span className="font-medium text-tinta tabular-nums">
                  {COCINA.minutos}&nbsp;min {COCINA.segundos}&nbsp;s
                </span>{' '}
                · meta {cocina.roja}&nbsp;min
              </li>
            )}
          </ul>
        </Suelta>
      </div>

      <Suelta i={1} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          {filtroCocina === 'botones' && <Segmentado etiqueta="Estación" opciones={opciones} valor={filtro} alCambiar={setFiltro} talla="md" />}
          {/* El resto de la vista (y la estación, si así se eligió en el panel) sale del botón por el cuello gotoso. */}
          <Menu apertura="estirar">
            <MenuBoton icono={FilterHorizontalIcon} flecha className="max-w-[calc(100vw-2rem)] [&_.a-menu-boton-texto]:min-w-0" aria-label={`Vista de cocina: ${filtroCocina === 'menu' ? `${nombreFiltro}, ` : ''}${ORDENES.find((o) => o.value === orden)!.label.toLowerCase()}`}>
              {filtroCocina === 'menu' ? (
                <>
                  <span className="-my-1 min-w-0 truncate py-1">{nombreFiltro}</span>
                  {/* En el teléfono más angosto no caben los dos: el orden se lee al abrir. */}
                  <span className="font-normal text-suave max-[22.4375rem]:hidden">{ORDENES.find((o) => o.value === orden)!.corto}</span>
                </>
              ) : (
                ORDENES.find((o) => o.value === orden)!.corto
              )}
            </MenuBoton>
            <MenuLista align="start" className="min-w-64">
              {filtroCocina === 'menu' && (
                <>
                  <MenuGrupo>
                    <MenuRotulo>Estación</MenuRotulo>
                    <MenuGrupoRadio value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
                      {opciones.map((o) => (
                        <MenuRadio key={o.value} value={o.value} aria-label={o['aria-label']}>
                          <span className="flex items-baseline gap-1.5">{o.label}</span>
                        </MenuRadio>
                      ))}
                    </MenuGrupoRadio>
                  </MenuGrupo>
                  <MenuRaya />
                </>
              )}
              <MenuGrupo>
                <MenuRotulo>Orden</MenuRotulo>
                <MenuGrupoRadio value={orden} onValueChange={(v) => ponerMia({ orden: v as Orden })}>
                  {ORDENES.map((o) => (
                    <MenuRadio key={o.value} value={o.value}>
                      {o.label}
                    </MenuRadio>
                  ))}
                </MenuGrupoRadio>
              </MenuGrupo>
              <MenuRaya />
              <MenuCasilla value="salidas" checked={verSalidas} onCheckedChange={(v) => ponerMia({ salidas: v })}>
                Mostrar las que salieron
              </MenuCasilla>
            </MenuLista>
          </Menu>
        </div>
        {/* Lo que se acabó: se marca aquí y la carta de los meseros lo sabe al momento. */}
        {(!MOTOR || carta.length > 0) && (
          <Boton tono="secundario" talla="chico" className="g-agotados" antes={Alert02Icon} aria-haspopup="dialog" onClick={() => setVerAgotados(true)}>
            Agotados
            {agotados > 0 && (
              <span key={agotados} className="a-brinca inline-block font-normal text-suave tabular-nums">
                {agotados}
              </span>
            )}
          </Boton>
        )}
      </Suelta>

      {/* La rejilla siempre está: al salir la última ficha se pliega en su sitio y entonces aparece el aviso. */}
      <ul ref={lista} {...estiraLista} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18.5rem),1fr))] gap-3 sm:gap-4">
        {visibles.map((c, k) => (
          <Ficha key={c.id} c={c} ahora={ahora} filtro={filtro} i={deInicio.current.has(c.id) ? 1 + Math.max(0, antiguedad.indexOf(c.id)) : 0} alTerminar={tocar} />
        ))}
      </ul>
      {visibles.length === 0 && (
        <Tarjeta i={3} className="grid place-items-center px-6 py-16 text-center">
          <span aria-hidden className="grid size-14 place-items-center rounded-full bg-hundido text-bien">
            <Ico icon={Tick02Icon} size={26} />
          </span>
          <h2 className="mt-5 text-[1.5rem] font-light tracking-[-0.03em]">{MOTOR && !llegaron ? (s.comandasDelMotor?.porque ? 'No se pueden ver las comandas' : 'Buscando las comandas') : filtro === 'todo' ? 'Cocina al corriente' : `Nada pendiente en ${laEstacion(filtro).nombre.toLowerCase()}`}</h2>
          <p className="a-etiqueta mt-2 max-w-[40ch] text-pretty">{MOTOR && !llegaron ? (s.comandasDelMotor?.porque ?? 'Llegan en un momento.') : 'Las comandas nuevas aparecen aquí en cuanto el mesero las envía desde Tomar orden.'}</p>
        </Tarjeta>
      )}
      <HojaAgotados abierta={verAgotados} alCerrar={() => setVerAgotados(false)} />

      {verSalidas && salieron.length > 0 && (
        <Suelta i={4} className="pt-8">
          <h2 className="a-etiqueta">En el pase y servidas</h2>
          <ul ref={salidas} {...estiraSalidas} className="mt-3 flex flex-wrap gap-2">
            {salieron.slice(0, 6).map((c) => (
              <li key={c.id} data-e={c.id} className="a-salida">
                <span className="font-medium">{deQuienEs(c)}</span>
                <span className="text-suave tabular-nums">{reloj((c.salio! - c.entro) / 1000)}</span>
                {/* Quién la tiene: en el pase espera a su mesero; servida, ya está en la mesa. */}
                <span className={c.servida ? 'text-tenue' : 'text-suave'}>{c.servida ? 'servida' : quienAtiende(c) ? `espera a ${quienAtiende(c)}` : 'en el pase'}</span>
                <button type="button" className="a-salida-regresa" aria-label={`Regresar la comanda de ${laMesa(c.mesa)} a la cola`} onClick={(e) => {
                  momento('deshacer', { desde: e.currentTarget })
                  regresarComanda(c.id)
                  // El botón se va con su ficha: el foco sigue a la comanda, que vuelve a la rejilla.
                  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-comanda="${c.id}"]`)?.focus({ preventScroll: true }))
                }}>
                  <Ico icon={Undo02Icon} size={15} stroke={1.8} />
                </button>
              </li>
            ))}
          </ul>
        </Suelta>
      )}
    </>
  )
}
