import { ArrowRight01Icon, MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'

import { momento } from '~/portal/momentos'
import { CampoCodigo, PedirOtro, useComprobar } from '~/publico/comprobar'
import { dice, type R as DelTelefono } from '~/publico/pasos'
import { comoSeDice, sirveTelefono } from '~/publico/telefono'
import type { Tema } from '~/tokens'

import { instanteDe, nombreDelDia, numeroDelDia } from './datos/fechas'
import type { HoraLibre, Mia, Min, No, PorqueNo, Puerta, R } from './datos/tipos'
import { Boton, Cambia, cx, Ico, vars } from './base'
import { altoDeHoja, ANCHA, cimaDe, dondeQuedo, encuadra, enEscena, esBajita, escenaDe, hacia, libreDe, OBJETO, recorre, ventanaDe } from './escena'
import { Fondo, PALETA_DE } from './fondo'
import { ListaDeDias, Semanas } from './piezas/dias'
import { ListaDeHoras, proponeHora, Rueda } from './piezas/hora'
import { Boleto } from './piezas/boleto'
import { Mapa, proponeMesa } from './piezas/mapa'
import { LaMesa } from './piezas/mesa'
import { LaMia } from './piezas/mia'
import { Parado } from './piezas/parado'
import { Quien } from './piezas/quien'
import { Riel } from './piezas/riel'
import type { Borrador, Vista } from './pasos'
import { diceHora, diceNo, dicePersonas, diceTrato, pesos, pregunta } from './textos'
import { useReserva, type Inicio } from './usa-reserva'
import { traeLetra, vestir } from './vestir'

// LA PÁGINA DE RESERVACIONES. Arriba una escena con una sola pieza que va cambiando (la mesa puesta, la rueda de las horas, el mapa,
// el boleto) y abajo una hoja de vidrio con la pregunta y un solo botón. Es la misma en el teléfono de quien reserva y en la vista
// previa de la configuración: sólo cambia la puerta.

export type DeReservar = { puerta: Puerta; tema: Tema; inicio?: Inicio; /** La página de verdad, con su dirección. */ conRuta?: boolean; /** A la página de pago. */ alIr: (url: string) => void; ahora: () => number; /** La vista previa: a qué parte se va, y con qué. Cada `vez` la lleva otra vez. */ lleva?: Lleva }
export type Lleva = Readonly<{ vez: number; vista: Vista; b?: Partial<Borrador>; mia?: Mia | null }>
const BOLETO = { ancho: 318, talon: 178, entero: 350, mesa: 70 }

export function Reservar(p: DeReservar) {
  const { puerta, tema, conRuta = false } = p
  const h = useReserva(puerta, { inicio: p.inicio, conRuta })
  const { casa, b, vista } = h
  const { lleva } = p
  useEffect(() => {
    if (lleva) h.va(lleva.vista, { b: { ...h.b, ...lleva.b }, mia: lleva.mia ?? null, mueve: null })
  }, [lleva?.vez])
  const v = useMemo(() => vestir(casa.cara, tema), [casa.cara, tema])
  useEffect(() => traeLetra(v.estilo.letra), [v.estilo.letra])

  // ── Lo que mide ──
  const raiz = useRef<HTMLDivElement>(null)
  const [mide, ponMide] = useState({ w: 390, h: 780 })
  const [alto, ponAlto] = useState(300)
  useLayoutEffect(() => {
    const e = raiz.current
    if (!e) return
    const f = () => ponMide({ w: e.clientWidth, h: e.clientHeight })
    f()
    const o = new ResizeObserver(f)
    o.observe(e)
    return () => o.disconnect()
  }, [casa.estado])
  const ancha = mide.w >= ANCHA
  const portada = v.estilo.portada && vista === 'personas' ? Math.round(Math.min(190, mide.h * 0.22)) : 0
  const cima = cimaDe(mide, vista) + portada
  const sinNombre = esBajita(mide) && vista !== 'personas' && vista !== 'mia'
  const hoja = altoDeHoja({ ...mide, alto, cima })
  const escena = useMemo(() => escenaDe({ ...mide, hoja, cima }), [mide, hoja, cima])

  // Con los nombres de verdad, el que no cabe se achica hasta caber. El que cabe se ve como siempre.
  const elNombre = useRef<HTMLHeadingElement>(null)
  const [cabeNombre, ponCabeNombre] = useState(1)
  useLayoutEffect(() => {
    if (!(typeof __MOTOR__ !== 'undefined' && __MOTOR__)) return
    const f = () => {
      const e = elNombre.current
      if (e?.scrollWidth) ponCabeNombre(Math.min(1, (vista === 'personas' ? e.parentElement! : e).clientWidth / e.scrollWidth))
    }
    f()
    void document.fonts.ready.then(f)
  }, [mide.w, vista, casa.negocio.nombre, casa.estado, v.estilo.letra, h.mias.length])

  // ── La hora ──
  const horas = h.horas ?? SIN_HORAS
  const [pasa, ponPasa] = useState<Min | null>(null)
  const minEnRueda = b.min ?? proponeHora(horas)
  const minVisto = pasa ?? minEnRueda
  const horaVista = horas.find((x) => x.min === minVisto) ?? null
  useEffect(() => ponPasa(null), [b.dia, b.personas, vista])

  // ── El lugar ──
  const mesaPuesta = b.lugar && 'mesa' in b.lugar ? b.lugar.mesa : null
  const zonaPuesta = b.lugar && 'zona' in b.lugar ? b.lugar.zona : null
  const [mirando, ponMirando] = useState<string | null>(null)
  const propuesta = useMemo(() => (casa.plano ? (proponeMesa(casa.plano, h.lugares, b.personas)?.id ?? null) : null), [casa.plano, h.lugares, b.personas])
  const [tocada, ponTocada] = useState<string | null>(null)
  const [negada, ponNegada] = useState<string | null>(null)
  useEffect(() => {
    if (!negada) return
    const t = setTimeout(() => ponNegada(null), 2600)
    return () => clearTimeout(t)
  }, [negada])
  useEffect(() => ponTocada(null), [b.dia, b.min, b.personas])
  const mesa = casa.plano?.mesas.find((m) => m.id === (tocada ?? mesaPuesta ?? propuesta)) ?? null
  const zona = mirando ?? mesa?.zona ?? casa.plano?.zonas[0]?.id ?? ''
  useEffect(() => ponMirando(null), [vista])
  // Lo que se ha recorrido el mapa. Mientras nadie lo mueva, la mesa escogida queda a la vista.
  const [corrido, ponCorrido] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => ponCorrido(null), [vista, zona])
  const hueco = libreDe(escena, casa.plano?.zonas.length ?? 0)
  const entera = casa.plano && encuadra(casa.plano, zona, hueco, ancha)
  const camara = entera && recorre(entera, corrido ?? hacia(casa.plano!, mesa?.zona === zona ? mesa.id : null, entera))
  const nombreDeZona = (id: string | undefined) => (casa.plano?.zonas ?? casa.zonas).find((z) => z.id === id)?.nombre ?? null
  const comoSeLlama = (n: string) => (/^\d/.test(n) ? `Mesa ${n}` : n)
  const lugar = b.cualquiera ? 'Donde haya' : mesaPuesta ? comoSeLlama(casa.plano?.mesas.find((m) => m.id === mesaPuesta)?.nombre ?? '') : nombreDeZona(zonaPuesta ?? undefined)

  // ── El teléfono ──
  const conocido = puerta.conocido()
  const [, otraVez] = useState(0)
  const abierta = useRef(performance.now())
  const trampa = useRef<HTMLInputElement>(null)
  const [falta, ponFalta] = useState(false)
  const c = useComprobar({
    puerta: { codigo: async (p) => delTelefono(await puerta.codigo(p)), comprobar: async (envio, codigo) => delTelefono(await puerta.comprobar({ envio, codigo })) },
    pideReto: async () => `ejemplo.${Math.round(performance.now() - abierta.current)}.${trampa.current?.value ?? ''}`,
    alComprobar: () => void aparta(),
  })
  const aparta = async () => {
    const r = await h.aparta()
    if (r) momento(r.ok ? 'listo' : 'error')
  }
  const enCodigo = vista === 'quien' && !conocido && c.paso !== 'telefono'
  const manda = (e: FormEvent) => {
    e.preventDefault()
    if (!b.nombre.trim()) {
      ponFalta(true)
      momento('error')
      return raiz.current?.querySelector<HTMLInputElement>('input[name=nombre]')?.focus()
    }
    momento('enviar')
    if (conocido) void aparta()
    else if (puerta.escrito && sirveTelefono(c.telefono)) {
      puerta.escrito(c.telefono)
      void aparta()
    }
    else void (enCodigo ? c.comprueba() : c.pide())
  }

  // ── Dónde va la pieza ──
  const cae = vista === 'lugar' && camara && mesa ? dondeQuedo(casa.plano!, mesa.id, camara) : null
  const boleto = vista === 'mia' ? h.mia : null
  const conBoleto = (vista === 'quien' || vista === 'mia') && (boleto !== null || (b.dia !== null && b.min !== null))
  const altoBoleto = boleto ? BOLETO.entero : BOLETO.talon
  const eb = Math.max(0.3, Math.min(ancha ? 1.35 : 1, (escena.h - 16) / altoBoleto, (escena.w - 32) / BOLETO.ancho))
  const [bx, by] = [escena.x + escena.w / 2, escena.y + escena.h / 2]
  // En el boleto la mesa se queda chiquita, en su esquina.
  const enBoleto = { x: bx + (BOLETO.ancho / 2 - BOLETO.mesa) * eb, y: by - (altoBoleto / 2 - BOLETO.mesa) * eb, escala: 0.33 * eb }
  const { x, y, escala } = conBoleto ? enBoleto : cae ? { x: cae.x, y: cae.y, escala: cae.lado / OBJETO } : enEscena(escena, ancha ? 1.9 : 1.15)
  const conRueda = v.traza.hora === 'ruleta'
  const enRueda = vista === 'hora' && conRueda && horas.length > 0 && minEnRueda !== null
  const cabe = conBoleto ? eb > 0.45 : escena.h >= 84

  // El título de cada paso recibe el foco: quien usa lector de pantalla se entera de que cambió la pregunta.
  const clave = enCodigo ? 'codigo' : vista
  const primera = useRef(true)
  useEffect(() => {
    if (primera.current) return void (primera.current = false)
    raiz.current?.querySelector<HTMLElement>('.r-panel:not([data-sale]) h2')?.focus({ preventScroll: true })
  }, [clave])

  // En pausa sólo se ve la que ya se tenía.
  const enPausa = typeof __MOTOR__ !== 'undefined' && __MOTOR__ && casa.estado === 'cerrada'
  if (casa.estado !== 'abierta' && !(enPausa && boleto))
    return (
      <div className="r" {...atributos(v, tema)} data-vista="parado" style={vars(v.vars)} ref={raiz}>
        <Fondo vista="dia" tema={v.tema} uno={v.estilo.color.de !== 'secciones'} />
        <Parado casa={casa} />
      </div>
    )

  const { negocio, textos } = casa
  const suma = (n: number) => {
    const personas = Math.min(casa.maxPersonas, Math.max(1, b.personas + n))
    if (personas === b.personas) return
    momento('cantidad')
    h.elige({ personas, lugar: null, cualquiera: false })
  }
  const logo = v.estilo.logo && negocio.logo ? negocio.logo[v.atributos['data-logo'] === 'oscuro' ? 'oscuro' : 'claro'] : null
  const tarde = casa.cancelaHoras !== null && b.dia !== null && b.min !== null && p.ahora() > instanteDe(b.dia, b.min, casa.zona) - casa.cancelaHoras * 3_600_000
  const trato = h.pide && diceTrato(h.pide, casa.cancelaHoras, tarde)
  const deHora = (x: HoraLibre | null) => x && ([x.hay === 'pocas' && 'Quedan pocas mesas.', diceTrato(x.pide, null)].filter(Boolean).join(' ') || null)
  const hayQueDecir = horas.some((x) => x.hay !== 'no' && deHora(x))

  return (
    <div className={cx('r', ancha && 'r-ancha')} ref={raiz} {...atributos(v, tema)} data-sin-nombre={sinNombre ? '' : undefined} data-paleta={PALETA_DE[vista]} data-vista={vista} style={vars({ ...v.vars, '--x': `${x}px`, '--y': `${y}px`, '--e': escala, '--hoja': `${hoja}px`, '--cima': `${cima}px`, '--foto': `${portada}px` })}>
      <Fondo vista={vista} tema={v.tema} uno={v.estilo.color.de !== 'secciones'} />
      {v.estilo.portada && <img className="r-portada" data-ve={portada ? '' : undefined} src={v.estilo.portada} alt="" />}
      <header className="r-cabeza">
        <h1 ref={elNombre} style={cabeNombre < 1 ? vars({ '--cabe': cabeNombre }) : undefined}>{logo ? <img src={logo} alt={negocio.nombre} /> : negocio.nombre}</h1>
        {negocio.domicilio && <p className="r-donde">{negocio.domicilio.split('\n')[0]}</p>}
        {vista !== 'mia' && !sinNombre && h.mias[0] && !h.mueve && (
          <button type="button" className="r-tuya" onClick={() => (momento('opcion'), h.ve(h.mias[0]))}>
            {nombreDelDia(h.mias[0].dia).slice(0, 3)} {numeroDelDia(h.mias[0].dia)}, {diceHora(h.mias[0].min)}
            <Ico icon={ArrowRight01Icon} size={16} />
          </button>
        )}
      </header>
      <Riel h={h} lugar={lugar} />

      <div className="r-escena">
        {casa.plano && camara && b.dia && b.min !== null && (
          <div className="r-capa" data-ve={vista === 'lugar' ? '' : undefined} inert={vista !== 'lugar'}>
            <Mapa plano={casa.plano} lugares={h.lugares} personas={b.personas} elegida={mesa?.id ?? null} alElegir={(id) => (ponTocada(id), ponNegada(null))} alNegar={ponNegada} escena={escena} ventana={ventanaDe(hueco, camara)} camara={camara} alRecorrer={(dx, dy) => ponCorrido((c) => ({ x: tope((c?.x ?? camara.x - entera!.x) + dx, camara.corre.x), y: tope((c?.y ?? camara.y - entera!.y) + dy, camara.corre.y) }))} alAsomar={(id) => ponCorrido(hacia(casa.plano!, id, entera!))} conDedo={conRuta} zona={zona} alZona={ponMirando} />
          </div>
        )}
        <div className="r-objeto" data-cae={cae ? '' : undefined} data-boleto={conBoleto ? '' : undefined} data-en-rueda={enRueda ? '' : undefined} data-ve={cabe ? '' : undefined} inert={!enRueda}>
          <div className="r-cara" data-ve={!enRueda && !cae ? '' : undefined}>
            <LaMesa n={boleto?.personas ?? b.personas} tope={casa.maxPersonas} />
          </div>
          {conRueda && horas.length > 0 && minEnRueda !== null && (
            <div className="r-cara" data-rueda="" data-ve={enRueda || cae ? '' : undefined}>
              <Rueda horas={horas} min={minEnRueda} tanda={b.dia ?? ''} alPasar={ponPasa} alElegir={(min) => (ponPasa(null), h.elige({ min, lugar: null, cualquiera: false }))} />
            </div>
          )}
        </div>
        {conBoleto && (
          <div className="r-lleva-boleto" style={vars({ '--bx': `${bx}px`, '--by': `${by}px`, '--be': eb })} data-cabe={cabe ? '' : undefined}>
            <Boleto
              dia={boleto?.dia ?? b.dia!}
              min={boleto?.min ?? b.min!}
              personas={boleto?.personas ?? b.personas}
              lugar={boleto ? (boleto.lugar ? [boleto.lugar.zona, boleto.lugar.mesa && comoSeLlama(boleto.lugar.mesa)].filter(Boolean).join(', ') : null) : lugar}
              nombre={boleto?.nombre ?? b.nombre}
              folio={boleto?.folio ?? null}
              estado={boleto?.estado ?? null}
            />
          </div>
        )}
      </div>

      <section className="r-hoja" aria-label="Reservar">
        <Cambia clave={clave} sentido={h.sentido} alMedir={ponAlto}>
          {vista === 'personas' && (
            <div className="r-paso">
              <h2 tabIndex={-1}>{pregunta('personas', casa)}</h2>
              {textos.bienvenida && <p>{textos.bienvenida}</p>}
              <div className="r-suma" role="group" aria-label="Personas">
                <button type="button" aria-label="Una menos" disabled={b.personas <= 1} onClick={() => suma(-1)}>
                  <Ico icon={MinusSignIcon} size={24} />
                </button>
                <output aria-live="polite">{dicePersonas(b.personas)}</output>
                <button type="button" aria-label="Una más" disabled={b.personas >= casa.maxPersonas} onClick={() => suma(1)}>
                  <Ico icon={PlusSignIcon} size={24} />
                </button>
              </div>
              {b.personas >= casa.maxPersonas && negocio.telefono && (
                <p>
                  Si son más, <a href={`tel:${negocio.telefono.replace(/[^\d+]/g, '')}`}>llámanos</a>.
                </p>
              )}
              <Boton ancho onClick={() => (momento('opcion'), h.sigue())}>
                Escoger el día
              </Boton>
            </div>
          )}
          {vista === 'dia' && (
            <div className="r-paso">
              <h2 tabIndex={-1}>{pregunta('dia', casa)}</h2>
              <NoContesta puerta={puerta} />
              {h.dias && (v.traza.dia === 'lista' ? <ListaDeDias dias={h.dias} dia={b.dia} alElegir={(dia) => h.sigue({ dia, min: null, lugar: null, cualquiera: false })} /> : <Semanas dias={h.dias} dia={b.dia} alElegir={(dia) => h.sigue({ dia, min: null, lugar: null, cualquiera: false })} />)}
            </div>
          )}
          {vista === 'hora' && (
            <div className="r-paso">
              <h2 tabIndex={-1}>{pregunta('hora', casa)}</h2>
              <NoContesta puerta={puerta} />
              {h.horas && !horas.some((x) => x.hay !== 'no') ? (
                <>
                  <p>Ese día ya no queda lugar para {dicePersonas(b.personas)}.</p>
                  <Boton ancho onClick={() => h.va('dia')}>
                    Escoger otro día
                  </Boton>
                </>
              ) : (
                <>
                  {!conRueda && <ListaDeHoras horas={horas} min={b.min} grande={v.traza.hora === 'lista'} alElegir={(min) => h.sigue({ min, lugar: null, cualquiera: false })} />}
                  {conRueda && (
                    <>
                      {hayQueDecir && <p className="r-renglon">{deHora(horaVista)}</p>}
                      <Boton ancho disabled={!horaVista || horaVista.hay === 'no'} onClick={() => (momento('opcion'), h.sigue({ min: minVisto }))}>
                        {minVisto === null ? 'A esa hora' : `A las ${diceHora(minVisto)}`}
                      </Boton>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {vista === 'lugar' && (
            <div className="r-paso">
              <h2 tabIndex={-1}>{pregunta('lugar', casa)}</h2>
              <NoContesta puerta={puerta} />
              {casa.plano ? (
                <>
                  <p className="r-renglon" aria-live="polite">
                    {negada ?? (mesa ? `${nombreDeZona(mesa.zona)}, para ${mesa.sillas}` : 'A esa hora ya no queda una libre.')}
                  </p>
                  <Boton ancho disabled={!mesa} onClick={() => (momento('opcion'), h.sigue({ lugar: { mesa: mesa!.id }, cualquiera: false }))}>
                    {mesa ? comoSeLlama(mesa.nombre) : 'Escoge una mesa'}
                  </Boton>
                </>
              ) : (
                <div className="r-partes">
                  {casa.zonas.map((z) => {
                    const libre = h.lugares?.zonas.find((x) => x.id === z.id)?.libre
                    return (
                      <button key={z.id} type="button" disabled={!libre} onClick={() => (momento('opcion'), h.sigue({ lugar: { zona: z.id }, cualquiera: false }))}>
                        {z.nombre}
                        <small>{libre ? '' : 'llena'}</small>
                      </button>
                    )
                  })}
                </div>
              )}
              <button type="button" className="r-liga r-centro" onClick={() => (momento('opcion'), h.sigue({ lugar: null, cualquiera: true }))}>
                Donde haya
              </button>
            </div>
          )}
          {vista === 'quien' && !enCodigo && (
            <form className="r-paso" noValidate onSubmit={manda}>
              <h2 tabIndex={-1}>{h.mueve ? 'Así queda' : pregunta('quien', casa)}</h2>
              {!h.mueve && <Quien casa={casa} nombre={b.nombre} respuestas={b.respuestas} falta={falta && !b.nombre.trim()} alCambiar={(x) => h.elige(x)} conocido={conocido} alOlvidar={() => (puerta.olvidar(), otraVez((n) => n + 1))} c={c} />}
              <input ref={trampa} className="r-trampa" tabIndex={-1} autoComplete="off" aria-hidden name="empresa" />
              <NoSePudo h={h} />
              {trato && !h.mueve && <p className="r-trato">{trato}</p>}
              <Boton type="submit" ancho disabled={h.ocupado || c.ocupado} aria-busy={h.ocupado || c.ocupado || undefined}>
                {h.mueve ? 'Guardar el cambio' : h.pide?.revisa ? 'Pedir la mesa' : h.pide?.cobro === 'anticipo' ? `Apartar con ${pesos(h.pide.total)}` : 'Reservar'}
              </Boton>
            </form>
          )}
          {enCodigo && (
            <form className="r-paso" noValidate onSubmit={manda}>
              <h2 tabIndex={-1}>Escribe el código</h2>
              <div className="pu">
                <CampoCodigo valor={c.codigo} alCambiar={c.escribeCodigo} mal={!!c.mal} ocupado={c.ocupado || h.ocupado} listo={c.paso === 'listo'} etiqueta={`Lo mandamos al ${comoSeDice(c.telefono)}`} descrito="r-mal-codigo" />
                <p id="r-mal-codigo" role="alert" className="pu-mal">
                  {c.mal && dice(c.mal)}
                </p>
                <NoSePudo h={h} />
                <div className="pu-pie">
                  <button type="button" className="pu-liga" disabled={c.ocupado} onClick={c.cambiarTelefono}>
                    Cambiar teléfono
                  </button>
                  <PedirOtro c={c} />
                </div>
              </div>
            </form>
          )}
          {vista === 'mia' && h.mia && <LaMia key={h.mia.llave} h={h} mia={h.mia} ahora={p.ahora} alIr={p.alIr} />}
        </Cambia>
      </section>
    </div>
  )
}
const SIN_HORAS: readonly HoraLibre[] = []
const tope = (n: number, a: number) => Math.min(a, Math.max(-a, n))
/** Lo que la pieza del teléfono sabe decir. Lo demás (la página se cerró a la mitad) es un «no se pudo, intenta otra vez». */
const SABE_DECIR = ['telefono', 'codigo-malo', 'codigo-vencido', 'espera', 'robot', 'sin-red', 'fallo'] as const
const sabe = (x: PorqueNo): x is (typeof SABE_DECIR)[number] => SABE_DECIR.some((y) => y === x)
const esNo = <T,>(r: R<T>): r is No => !r.ok
const delTelefono = <T,>(r: R<T>): DelTelefono<T> => (esNo(r) ? { ok: false, porque: sabe(r.porque) ? r.porque : 'fallo', espera: r.espera, quedan: r.quedan } : r)
const atributos = (v: ReturnType<typeof vestir>, tema: Tema) => ({ ...v.atributos, 'data-theme': v.tema, 'data-tema-telefono': tema })

const SIEMPRE_CONTESTA = () => false
/** Lo que hay libre todavía no llega. */
function NoContesta({ puerta }: { puerta: Puerta }) {
  const caida = useSyncExternalStore(puerta.alCambiar, puerta.caida ?? SIEMPRE_CONTESTA)
  return caida ? (
    <div className="r-no" role="alert">
      <p>No se pudo ver qué hay libre. Se vuelve a intentar solo.</p>
    </div>
  ) : null
}

/** No se pudo, y a un toque lo que más se parece. */
function NoSePudo({ h }: { h: ReturnType<typeof useReserva> }) {
  if (!h.no) return null
  return (
    <div className="r-no" role="alert">
      <p>{diceNo(h.no)}</p>
      {!!h.no.parecidas?.length && (
        <div>
          {h.no.parecidas.map((x) => (
            <button key={`${x.dia}${x.min}${x.nombre}`} type="button" disabled={h.ocupado} onClick={() => void h.tomaParecida(x)}>
              {x.dia !== h.b.dia && `${nombreDelDia(x.dia).slice(0, 3)} ${numeroDelDia(x.dia)}, `}
              {diceHora(x.min)}
              <small>{/^\d/.test(x.nombre) ? `Mesa ${x.nombre}` : x.nombre}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
