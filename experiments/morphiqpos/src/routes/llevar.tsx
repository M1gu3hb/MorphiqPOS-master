import { Add01Icon, ArrowRight01Icon, Cancel01Icon, Search01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'

import type { Billetes } from '~/data/billetes'
import { comoSeLlama, cuantoFalta, cuentaDe, estaLista, faltanDe, horaDe, laQueUrge, MINUTO_AHORA, piezasDe, prisaDe, seDevuelve, totalPedido, type Pedido } from '~/data/llevar'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { devueltoDelTicket, noAlcanzaParaCancelar, porCancelar, useSesion } from '~/site/datos/estado'
import { MOTOR } from '~/site/datos/encendido'
import { idDeCuenta } from '~/site/datos/ordenes-vivas'
import type { SeVenden } from '~/site/datos/ventas-del-motor'
import { conGerencia } from '~/site/gerencia'
import { enLinea, idDeTrabajo } from '~/site/idavuelta'
import { abrirBolsaNueva, agregarPedido, atender, cancelarBolsa, cancelarPedido, corregirBolsa, corregirPedido, dondeSeCobro, entregarBolsa, hayPorArmar, nadaPagado, numeroNuevo, recienAtendida, sacarPedido, usePedidos, useYaLlegaron } from '~/site/llevar'
import { usePersona } from '~/site/persona'
import { navegar } from '~/site/router'
import { puede } from '~/site/routes'
import { useVentaGuardada } from '~/site/venta-guardada'
import { pedirAutorizacion, quienFirma } from '~/ui/autorizar'
import { avisar } from '~/ui/aviso'
import { cx, Ico, useMedia } from '~/ui/base'
import { diceNoAlcanza } from '~/ui/caja'
import { cancelarElCobro } from '~/ui/cobro/pagos'
import { HojaLinea } from '~/ui/comanda/hoja-linea'
import { Boton } from '~/ui/controles'
import { CAMPO } from '~/ui/entradas'
import { Bolsa } from '~/ui/llevar/bolsa'
import { DatosDeLaBolsa, horaQueSePuede, type Borrador } from '~/ui/llevar/datos'
import { CancelarBolsa, FichaDeBolsa } from '~/ui/llevar/ficha'
import { Cambia } from '~/ui/cambia'
import { Trayendo } from '~/ui/llevar/trayendo'
import { Suelta } from '~/ui/tarjeta'

// PARA LLEVAR. El mostrador: cada pedido es una bolsa parada en la repisa, en el orden de su hora prometida. La que se toca
// pasa al frente y a su lado queda lo que hay que hacer con ella. Un pedido nuevo es una bolsa nueva: su etiqueta se escribe
// mientras se llenan los datos.

const LUGAR_PARA_BUSCAR = 8
const sinAcentos = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const comoVa = (p: Pedido) => {
  if (p.devuelto) return 'Devuelta'
  if (p.porDevolver) return 'Por devolver'
  if (p.deAyer) return 'Ayer'
  if (estaLista(p)) return 'Lista'
  if (prisaDe(p) !== 'mal') return `en ${cuantoFalta(p.para)}`
  // En la repisa cabe un renglón: pasada la hora, sólo las horas. Los minutos los dice su ficha.
  const tarde = MINUTO_AHORA - p.para
  return `${tarde < 60 ? cuantoFalta(p.para) : `${Math.floor(tarde / 60)}\u00a0h`} tarde`
}

// ─── La etiqueta ────────────────────────────────────────────────────────────

/** Lo que dice la bolsa del frente. Es el título de la vista: el nombre no se repite al lado. */
function EtiquetaGrande({ numero, nombre, para, pie, escribe = false }: { numero: number; nombre: string; para: string; pie: string; escribe?: boolean }) {
  return (
    <span className="b-et" data-largo={nombre.length > 26 ? 'mucho' : nombre.length > 16 ? 'algo' : undefined}>
      <span className="b-et-alto">
        <span>Para llevar</span>
        <span className="tabular-nums">{numero}</span>
      </span>
      <span className="b-et-nombre">
        {nombre}
        {escribe && <span className="b-et-cursor" />}
      </span>
      <span className="b-et-bajo">
        <span className="b-et-hora">{para}</span>
        <span>{pie}</span>
      </span>
    </span>
  )
}

// ─── La repisa ──────────────────────────────────────────────────────────────

function EnRepisa({ p, elegida, ancho, alElegir }: { p: Pedido; elegida: boolean; ancho: number; alElegir: (e: MouseEvent<HTMLButtonElement>) => void }) {
  const prisa = prisaDe(p)
  const lista = estaLista(p)
  return (
    <li className="b-lugar" data-id={p.id}>
      <button type="button" className="b-toque" aria-pressed={elegida} onClick={alElegir} aria-label={`${comoSeLlama(p)}${p.nombre ? `, bolsa ${p.numero}` : ''}, para las ${horaDe(p.para)}, ${p.porDevolver ? 'falta devolver una parte' : lista ? 'lista' : `faltan ${faltanDe(p)}, ${comoVa(p)}`}`}>
        <Bolsa pedido={p} ancho={ancho} className="b-chica">
          {p.nombre ? (
            <span className="b-et b-et-chica" data-largo={p.nombre.length > 12 ? 'algo' : undefined}>
              <span className="b-et-num">{p.numero}</span>
              <span className="b-et-nombre">{p.nombre}</span>
            </span>
          ) : (
            <span className="b-et b-et-numero">{p.numero}</span>
          )}
        </Bolsa>
        <span className="b-pie">
          <span className="b-pie-hora">{horaDe(p.para)}</span>
          <span className="b-pie-va" data-prisa={p.deAyer || p.devuelto || p.porDevolver ? undefined : lista ? 'lista' : prisa}>
            {lista && !p.deAyer && !p.devuelto && !p.porDevolver && <Ico icon={Tick02Icon} size={14} stroke={2.2} />}
            {comoVa(p)}
          </span>
        </span>
      </button>
    </li>
  )
}

// ─── La pantalla ────────────────────────────────────────────────────────────

const primera = (ps: readonly Pedido[]) => laQueUrge(ps)?.id
const borrador = (): Borrador => ({ nombre: '', telefono: '', para: MINUTO_AHORA + 25, paga: 'recoger' })
const SALE = 620
const EN_BLANCO: Pedido = { id: 'v', numero: 1, nombre: '', para: 0, lineas: [] }

type Vista = { que: 'ver' } | { que: 'nueva' | 'corrige'; b: Borrador } | { que: 'cancela' }
const VER: Vista = { que: 'ver' }
const seEscribe = (e: Element | null) => !!e?.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="menu"]')

export default function ParaLlevar() {
  const pedidos = usePedidos()
  const llegaron = useYaLlegaron()
  const sesion = useSesion()
  const alFrenteVa = () => pedidos.find((x) => x.id === recienAtendida())?.id ?? primera(pedidos)
  const [cual, setCual] = useState(alFrenteVa)
  const [vista, setVista] = useState<Vista>(() => (hayPorArmar() ? { que: 'nueva', b: borrador() } : VER))
  const [seVa, setSeVa] = useState<{ id: string; como: 'entregada' | 'quitada' } | null>(null)
  const [busca, setBusca] = useState('')
  const [fallo, setFallo] = useState<string | null>(null)
  const [linea, setLinea] = useState<string | null>(null)
  const ancho = useMedia('(min-width: 1280px)')
  const medio = useMedia('(min-width: 640px)')
  const bajita = useMedia('(max-height: 819.98px)')
  const estrecha = useMedia('(max-width: 1179.98px)')
  const buscador = useRef<HTMLInputElement>(null)
  const repisa = useRef<HTMLUListElement>(null)
  /** Con el motor: el de la bolsa que se está llenando. Dos toques en «Elegir platillos» son una bolsa. */
  const gesto = useRef(idDeTrabajo('bolsa'))
  /** Se espera al servidor: otro toque no lo repite. */
  const esperando = useRef(false)
  const unaVez = async (hacer: () => Promise<void>) => {
    if (esperando.current) return
    esperando.current = true
    try {
      await hacer()
    } finally {
      esperando.current = false
    }
  }
  const p = pedidos.find((x) => x.id === cual)
  // Con el motor las bolsas llegan después de la pantalla, y otro aparato puede llevarse la que se ve: pasa al frente la que sigue.
  const sinFrente = MOTOR && !p && pedidos.length > 0
  useLayoutEffect(() => {
    if (!sinFrente) return
    setCual(alFrenteVa())
    setVista((v) => (v.que === 'nueva' ? v : VER))
  }, [sinFrente])
  // Quién cobra se decide en Ventas y cobro.
  const { anotarBilletes } = useVentaGuardada()
  const rol = usePersona()?.rol
  const cobra = !rol || puede(rol, 'cobrar')
  // Lo que se cobró aquí se devuelve de este cajón y en este turno, como cualquier ticket.
  const folio = p?.devuelto ? undefined : p?.folio
  const falta = folio ? noAlcanzaParaCancelar(sesion, folio) : null
  const donde = folio ? dondeSeCobro(sesion, folio) : 'aqui'
  const deAqui = !!folio && porCancelar(sesion, folio).length > 0
  const porQueNo =
    p?.tarjeta === 'enCamino'
      ? 'Su tarjeta va en camino: todavía no se sabe si pasó. Espera a que conteste el banco.'
      : p?.tarjeta
        ? `No se sabe si pasó su tarjeta. ${cobra ? 'Acláralo primero en «Ver el cobro».' : 'Primero lo aclara la caja, en Cobrar.'}`
        : p?.parte
          ? 'Ya pagó una parte. Cancélala primero en Ventas, en Abiertas.'
          : donde === 'otra'
            ? `${deAqui ? 'Una parte se cobró' : 'Se cobró'} en otra caja. Devuélvela completa en Ventas.`
            : donde === 'corte'
              ? `${deAqui ? 'Una parte' : 'Ese cobro'} ya entró en un corte. Devuélvela completa en Ventas.`
              : folio && devueltoDelTicket(sesion, folio) > 0
                ? 'Ya se devolvió una parte. Lo demás se devuelve en Ventas.'
                : falta
                  ? diceNoAlcanza(falta)
                  : undefined
  const nueva = vista.que === 'nueva' ? vista.b : null
  const corrige = vista.que === 'corrige' ? vista.b : null
  const listas = pedidos.filter((x) => estaLista(x) && !x.devuelto).length
  const tarde = pedidos.filter((x) => prisaDe(x) === 'mal').length
  const muchas = pedidos.length > LUGAR_PARA_BUSCAR
  const texto = sinAcentos(busca.trim())
  const coinciden = (t: string) => pedidos.filter((x) => (/^\d+$/.test(t) ? String(x.numero).startsWith(t) : sinAcentos(x.nombre).split(' ').some((n) => n.startsWith(t)) || sinAcentos(x.nombre).includes(t)))
  const visibles = texto ? coinciden(texto) : pedidos
  const siguiente = numeroNuevo()
  const angosto = useMedia('(max-width: 359.98px)')
  const grande = angosto ? 124 : !medio ? 152 : bajita ? (estrecha ? 236 : 250) : ancho ? 316 : 290
  const chica = !medio ? 76 : bajita ? 100 : 116

  // Con teclado basta empezar a escribir el nombre o el número: se va al buscador.
  useEffect(() => {
    if (!muchas) return
    const alTeclear = (e: globalThis.KeyboardEvent) => {
      if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey || seEscribe(document.activeElement)) return
      buscador.current?.focus()
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [muchas])

  const buscar = (t: string) => {
    setBusca(t)
    const limpio = sinAcentos(t.trim())
    // Al borrar vuelven todas, con la elegida a la vista.
    if (!limpio) return void requestAnimationFrame(() => repisa.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' }))
    const hay = coinciden(limpio)
    // La que coincide pasa al frente sola. Su número completo gana: el 2 no espera al 20.
    const esa = hay.find((x) => String(x.numero) === limpio) ?? (hay.some((x) => x.id === cual) ? undefined : hay[0])
    if (!esa || esa.id === cual) return
    setVista(VER)
    setCual(esa.id)
  }
  const alEnter = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !visibles[0]) return
    setVista(VER)
    setCual(visibles[0].id)
  }
  const alFrente = (id: string) => (e: MouseEvent<HTMLElement>) => {
    momento('opcion', { desde: e.currentTarget })
    setVista(VER)
    setCual(id)
  }

  /** La bolsa se va con su gesto y después sale de la lista. */
  const sale = (x: Pedido, como: 'entregada' | 'quitada', alSalir: () => void) => {
    setSeVa({ id: x.id, como })
    setTimeout(() => {
      alSalir()
      setCual(primera(pedidos.filter((y) => y.id !== x.id)))
      setSeVa(null)
      setBusca('')
      setVista(VER)
    }, SALE)
  }
  const entregar = (e: MouseEvent<HTMLElement>) => {
    if (!p) return
    if (!enLinea()) {
      momento('error', { desde: e.currentTarget })
      return setFallo(p.id)
    }
    const { id, devuelto } = p
    const nombre = comoSeLlama(p)
    if (MOTOR) {
      const boton = e.currentTarget
      return void unaVez(async () => {
        const quitar = await entregarBolsa(p)
        momento('servida', { desde: boton })
        sale(p, devuelto ? 'quitada' : 'entregada', quitar)
        avisar({ titulo: devuelto ? `${nombre}: fuera de la repisa` : `${nombre} se llevó su pedido`, tono: 'bien', icono: Tick02Icon })
      })
    }
    momento('servida', { desde: e.currentTarget })
    let deshacer = () => {}
    sale(p, devuelto ? 'quitada' : 'entregada', () => (deshacer = sacarPedido(id)))
    avisar({ titulo: devuelto ? `${nombre}: fuera de la repisa` : `${nombre} se llevó su pedido`, tono: 'bien', icono: Tick02Icon, accion: { texto: 'Deshacer', alHacer: () => (deshacer(), setCual(id)) } })
  }
  /** Con qué se pagó, y lo que lleva. Sólo con el motor. */
  const { pagos, renglones } = (p && sesion.cuentas?.[cuentaDe(p)]?.de) ?? {}
  const cancelar = async (motivo: string, boton: HTMLElement, seVenden: SeVenden, billetes?: Billetes) => {
    if (!p) return
    const total = p.pagado ? seDevuelve(p) : totalPedido(p)
    const asunto = { que: `Cancelar la bolsa ${p.numero}${p.nombre && `, de ${p.nombre}`}`, cifra: -total, motivo }
    if (MOTOR)
      return unaVez(async () => {
        // Ya cobrada: se devuelve por donde se pagó, con el PIN de gerencia, y sale de la repisa al ponerse al día.
        if (typeof __MOTOR__ !== 'undefined' && __MOTOR__ && p.pagado) {
          const cuentaId = idDeCuenta(cuentaDe(p))
          if (cuentaId && (await cancelarElCobro({ cuentaId, dice: `la bolsa ${p.numero}`, centavos: Math.round(total * 100), motivo, pagos: pagos ?? [], seVenden, billetes }))) momento('cancelado', { desde: boton })
          return setVista(VER)
        }
        // Sin nada en cocina no hay qué autorizar. Si hay, el servidor pide el PIN.
        const quitar = await cancelarBolsa(p, (hacer) => conGerencia(asunto, rol === 'duena' || !p.lineas.some((l) => !l.sinMandar), hacer), motivo)
        if (!quitar) return
        momento('cancelado', { desde: boton })
        avisar({ titulo: `Bolsa ${p.numero} cancelada`, detalle: `${comoSeLlama(p)} · ${motivo}`, tono: 'alerta', icono: Cancel01Icon })
        sale(p, 'quitada', quitar)
      })
    const g = await pedirAutorizacion(asunto)
    if (!g) return
    const hacer = () => cancelarPedido(p, { motivo, quien: quienFirma(), autorizo: g.corto })
    // Mientras se autorizaba, el efectivo pudo salir del cajón, o la bolsa se pudo cobrar: entonces no se cancela, y ya lo dice la hoja.
    if (p.pagado ? !hacer() : !nadaPagado(p.id)) return momento('error', { desde: boton })
    momento('cancelado', { desde: boton })
    avisar({ titulo: p.pagado ? `Se devolvieron ${enDinero(total)}` : `Bolsa ${p.numero} cancelada`, detalle: `${comoSeLlama(p)} · ${motivo} · autorizó ${g.corto}`, tono: 'alerta', icono: Cancel01Icon })
    if (p.pagado) return setVista(VER)
    sale(p, 'quitada', hacer)
  }
  // Orden y Cobrar son las de siempre: la bolsa se abre ahí como una cuenta más.
  const irA = (ruta: 'orden' | 'cobrar', desde?: HTMLElement) => {
    if (!p) return
    atender(p)
    navegar(ruta, desde)
  }
  const abrirLinea = (id: string) => {
    if (!p) return
    atender(p)
    setLinea(id)
  }
  const elegirPlatillos = (e: MouseEvent<HTMLElement>) => {
    if (!nueva) return
    if (MOTOR) {
      const boton = e.currentTarget
      return void unaVez(async () => {
        const suya = await abrirBolsaNueva(gesto.current, { nombre: nueva.nombre.trim(), telefono: nueva.telefono.trim() || undefined, para: nueva.para, pagaAhora: nueva.paga === 'ahora' })
        if (!suya) return setVista(VER)
        atender(suya)
        navegar('orden', boton)
      })
    }
    const pedido: Pedido = { id: `p${siguiente}`, numero: siguiente, nombre: nueva.nombre.trim(), telefono: nueva.telefono.trim() || undefined, para: nueva.para, pagaAhora: nueva.paga === 'ahora', lineas: [] }
    agregarPedido(pedido)
    atender(pedido)
    navegar('orden', e.currentTarget)
  }
  const guardar = (e: MouseEvent<HTMLElement>) => {
    if (!p || !corrige) return
    const datos = { nombre: corrige.nombre.trim(), telefono: corrige.telefono.trim() || undefined, para: corrige.para }
    const boton = e.currentTarget
    if (MOTOR)
      return void unaVez(async () => {
        await corregirBolsa(p, datos)
        momento('mudanza', { desde: boton })
        setVista(VER)
      })
    momento('mudanza', { desde: boton })
    corregirPedido(p.id, datos)
    setVista(VER)
  }
  const pon = (e: MouseEvent<HTMLElement>) => {
    momento('abrirMesa', { desde: e.currentTarget })
    gesto.current = idDeTrabajo('bolsa')
    setVista({ que: 'nueva', b: borrador() })
  }

  const cabecera = (
    <Suelta i={0} className="b-cab">
      <div>
        <h1 className="text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Para llevar</h1>
        {pedidos.length > 0 && (
          <p className="b-cuantas">
            <span>
              <b>{pedidos.length}</b> {pedidos.length === 1 ? 'bolsa' : 'bolsas'}
            </span>
            {listas > 0 && (
              <span data-va="lista">
                <b>{listas}</b> {listas === 1 ? 'lista' : 'listas'}
              </span>
            )}
            {tarde > 0 && (
              <span data-va="mal">
                <b>{tarde}</b> tarde
              </span>
            )}
          </p>
        )}
      </div>
      {!nueva && pedidos.length > 0 && (
        <div className="b-cab-acciones">
          {muchas && (
            <label className="b-busca">
              <Ico icon={Search01Icon} size={18} />
              <span className="sr-only">Buscar por nombre o número</span>
              <input ref={buscador} type="search" value={busca} placeholder="Nombre o número" autoComplete="off" spellCheck={false} enterKeyHint="search" onChange={(e) => buscar(e.target.value)} onKeyDown={alEnter} className={cx(CAMPO, 'pl-10')} />
            </label>
          )}
          <Boton tono="secundario" talla={angosto ? 'chico' : undefined} antes={Add01Icon} onClick={pon}>
            Bolsa nueva
          </Boton>
        </div>
      )}
    </Suelta>
  )

  if (!llegaron && !nueva) return <Trayendo chica={chica} />
  if (pedidos.length === 0 && !nueva)
    return (
      <div className="b-pantalla">
        {cabecera}
        <Suelta i={1} className="b-vacia">
          <Bolsa pedido={EN_BLANCO} ancho={grande} forma="abierta">
            <span className="b-et" />
          </Bolsa>
          <div>
            <p className="text-[1.5rem] font-light tracking-[-0.03em]">Nadie ha pedido para llevar</p>
            <Boton antes={Add01Icon} className="mt-5" onClick={pon}>
              Bolsa nueva
            </Boton>
          </div>
        </Suelta>
      </div>
    )

  const lineas = p ? (sesion.comandas[cuentaDe(p)] ?? []) : []
  const abierta = lineas.find((l) => l.id === linea) ?? null
  const cuantas = p ? piezasDe(p) : 0
  return (
    <div className="b-pantalla" data-nueva={nueva ? '' : undefined} data-una={texto && visibles.length === 1 ? '' : undefined}>
      {cabecera}
      <section className="b-frente" aria-label={nueva ? 'Bolsa nueva' : p ? `Pedido de ${comoSeLlama(p)}` : undefined}>
        <Suelta i={0} className="b-frente-bolsa">
          {/* La bolsa llega y se va con su propio movimiento: suelta aquí, el de entrada de la pantalla se lo quitaba. */}
          <div>
            {nueva ? (
              <Cambia key="nueva" como="solo">
                <Bolsa pedido={{ ...EN_BLANCO, id: 'nueva' }} ancho={grande} nueva>
                  <EtiquetaGrande numero={siguiente} nombre={nueva.nombre} para={horaDe(nueva.para)} pie={nueva.paga === 'ahora' ? 'Paga ahora' : 'Paga al recoger'} escribe />
                </Bolsa>
              </Cambia>
            ) : (
              p && (
                <Cambia key={p.id} como="solo">
                  <Bolsa pedido={p} ancho={grande} className={cx('b-llega', seVa?.id === p.id && (seVa.como === 'entregada' ? 'b-se-va' : 'b-se-quita'))}>
                    <EtiquetaGrande numero={p.numero} nombre={corrige?.nombre ?? comoSeLlama(p)} para={horaDe(corrige?.para ?? p.para)} pie={`${cuantas.toLocaleString('es-MX')} ${cuantas === 1 ? 'pieza' : 'piezas'}`} escribe={!!corrige} />
                  </Bolsa>
                </Cambia>
              )
            )}
          </div>
        </Suelta>
        {nueva ? (
          <DatosDeLaBolsa key="nueva" b={nueva} alCambiar={(b) => setVista({ que: 'nueva', b })} conPago>
            <Boton tono="secundario" onClick={() => setVista(VER)} antes={Cancel01Icon} aria-label="Dejar la bolsa nueva">
              Dejar
            </Boton>
            <Boton icono={ArrowRight01Icon} className="flex-1" onClick={elegirPlatillos}>
              Elegir platillos
            </Boton>
          </DatosDeLaBolsa>
        ) : corrige ? (
          <DatosDeLaBolsa key="corrige" b={corrige} alCambiar={(b) => setVista({ que: 'corrige', b })}>
            <Boton tono="secundario" onClick={() => setVista(VER)}>
              Regresar
            </Boton>
            <Boton className="flex-1" onClick={guardar}>
              Guardar
            </Boton>
          </DatosDeLaBolsa>
        ) : p && vista.que === 'cancela' ? (
          <CancelarBolsa key={anotarBilletes ? pagos?.length : undefined} p={p} pagos={pagos} renglones={renglones} no={porQueNo} alDejar={() => setVista(VER)} alCancelar={cancelar} />
        ) : (
          p && (
            <FichaDeBolsa
              key={p.id}
              p={p}
              fallo={fallo === p.id}
              cobra={cobra}
              entregar={entregar}
              cobrar={(e) => irA('cobrar', e.currentTarget)}
              orden={() => irA('orden')}
              corregir={() => setVista({ que: 'corrige', b: { nombre: p.nombre, telefono: p.telefono ?? '', para: horaQueSePuede(p.para), paga: 'recoger' } })}
              cancelar={() => setVista({ que: 'cancela' })}
              linea={abrirLinea}
            />
          )
        )}
      </section>
      {/* Con la primera del día no hay otras que enseñar. */}
      {pedidos.length > (nueva ? 0 : 1) && (
        <Suelta i={2} className="b-repisa">
          <ul ref={repisa} className="b-fila" data-muchas={visibles.length > LUGAR_PARA_BUSCAR ? '' : undefined}>
            {visibles.map((x) => (
              <EnRepisa key={x.id} p={x} elegida={!nueva && x.id === cual} ancho={chica} alElegir={alFrente(x.id)} />
            ))}
            {visibles.length === 0 && (
              <li className="b-ninguna">
                Ninguna bolsa con «{busca.trim()}»
                <button type="button" className="b-ver-todas" onClick={() => buscar('')}>
                  Ver todas
                </button>
              </li>
            )}
          </ul>
          <span aria-hidden className="b-tabla" />
        </Suelta>
      )}
      {p && <HojaLinea linea={abierta} mesa={cuentaDe(p)} hecha={!!p.lineas.find((l) => l.id === linea)?.lista} alCerrar={() => setLinea(null)} />}
    </div>
  )
}
