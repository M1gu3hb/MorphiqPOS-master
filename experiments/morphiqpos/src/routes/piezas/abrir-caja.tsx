import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { cuadra } from '~/data/caja'
import { inicialesDe, montosDe, otroDia, type CajaDelNegocio } from '~/data/cajas'
import { enDinero } from '~/data/restaurante'
import type { Cajon, Escena } from '~/maqueta/cajones-pintado'
import { momento } from '~/momentos'
import { cajaDeEsteAparato } from '~/site/datos/aparatos'
import { conCuantoAbre, useCajasDelNegocio } from '~/site/cajas'
import { delMotor } from '~/site/datos/caja-del-motor'
import { MOTOR } from '~/site/datos/encendido'
import { conGerencia } from '~/site/gerencia'
import { SIN_RED, useEnLinea } from '~/site/idavuelta'
import { usePersona } from '~/site/persona'
import { tomarCajasGuardadas } from '~/site/reglas-caja'
import { navegar } from '~/site/router'
import { abrirTurno, cajaDe, cajaQueCobra, centavos, esDeGesto, exigir, gestos, traerCaja, usarCaja, useGesto, useSesion, type OtraCaja, type Sesion } from '~/site/sesion'
import { pedirAutorizacion } from '~/ui/autorizar'
import { cx, Ico, vars } from '~/ui/base'
import { HojaReabrir } from '~/ui/caja'
import { Cambia } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Teclado, teclear } from '~/ui/entradas'
import { useSinSegundoToque } from '~/ui/hoja'
import { Mostrador } from '~/ui/mostrador'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { paraTeclear, Tecleada, vistoDe } from '~/ui/tecleada'

// ABRIR CAJA. Una sola respuesta enorme por momento: con cuánto abre, quién la tiene, que ya está aquí, o que se quedó
// abierta de otro día. El mostrador enseña lo mismo con sus cajones, y tocar un cajón es tocar su renglón.

/**
 * `elegir`: libre, a punto de abrir. `espera`: hay que cerrar antes la de este aparato (cobra en una a la vez).
 * `ocupada`: la tiene otro aparato. `ayer`: se quedó abierta de otro día. `llenas`: todas están en otros aparatos.
 * `faltan`: sólo con el motor, todavía no se sabe cuáles hay.
 */
type Paso = 'faltan' | 'elegir' | 'abierta' | 'ocupada' | 'traida' | 'ayer' | 'espera' | 'llenas'
type Dice = { antes: string; grande: ReactNode; letras?: string; despues?: readonly ReactNode[]; pie?: ReactNode; nota?: ReactNode; lee: string }

const corto = (nombre: string) => nombre.split(' ')[0] ?? nombre
/** Con cuánto abre una caja, en pesos: siempre lo fijo. */
const loFijo = (id: string | null) => conCuantoAbre(id) / 100
/** Las propinas que el último corte dejó en el cajón: no son parte del fondo. */
const aparte = (n: number) => `Aparte hay ${enDinero(n)} del equipo, en propinas.`
const NOMBRE_LARGO = 18
const CIFRA_LARGA = 100_000

function pasoDe(s: Sesion, id: string | null, traida: boolean): Paso {
  if (id === null) return 'llenas'
  const { turno, donde } = cajaDe(s, id)
  const cobra = cajaQueCobra(s)
  if (!turno) return cobra === null ? 'elegir' : 'espera'
  if (donde) return cobra === null ? 'ocupada' : 'espera'
  return turno.dia ? 'ayer' : traida ? 'traida' : 'abierta'
}

const cajonDe = (c: CajaDelNegocio, { turno, donde }: OtraCaja, aqui: boolean): Cajon => ({
  id: c.id,
  nombre: c.nombre,
  color: c.color,
  ...(turno && { llave: inicialesDe(turno.quien) }),
  ...(aqui && turno?.dia && !donde && { ayer: otroDia(turno.dia, new Date()).papel }),
})

// ─── Las cajas del negocio ──────────────────────────────────────────────────

/** De quién es, o si está libre. */
function Quien({ turno, donde, aqui }: Pick<OtraCaja, 'turno' | 'donde'> & { aqui: boolean }) {
  if (!turno) return <span>{aqui ? 'En este aparato' : 'Libre'}</span>
  const dia = turno.dia && otroDia(turno.dia, new Date()).corto
  return (
    <span className="ac-quien">
      <b translate="no">{turno.quien}</b>
      <small>{dia ? `Desde ${dia}` : donde ? `Desde las ${turno.abrio}` : 'En este aparato'}</small>
    </span>
  )
}

function Lista({ s, cajas, elegida, aqui, alElegir }: { s: Sesion; cajas: readonly CajaDelNegocio[]; elegida: string | null; aqui: string | null; alElegir: (id: string) => void }) {
  return (
    <Tarjeta i={2} hueco="ac-lista-hueco" className="ac-lista">
      <ul aria-label="Cajas del negocio">
        {cajas.map((c) => {
          const { turno, donde } = cajaDe(s, c.id)
          return (
            <li key={c.id}>
              <button type="button" aria-pressed={c.id === elegida} onClick={() => alElegir(c.id)}>
                <i aria-hidden className="ac-cajita" style={{ '--caja': c.color } as CSSProperties} />
                <strong translate="no">{c.nombre}</strong>
                <Quien turno={turno} donde={donde} aqui={c.id === aqui} />
                <Ico icon={ArrowRight01Icon} size={16} />
              </button>
            </li>
          )
        })}
      </ul>
    </Tarjeta>
  )
}

// ─── La pantalla ────────────────────────────────────────────────────────────

/** `alSeguir`: ya se puede con lo que se venía a hacer en esta pantalla (cobrar, o el corte). */
export function AbrirCaja({ donde, alSeguir }: { donde: 'cobrar' | 'corte'; alSeguir: () => void }) {
  const s = useSesion()
  const persona = usePersona()
  const enLinea = useEnLinea()
  const { cajas } = useCajasDelNegocio()
  // Se abre con lo que haya ahora, aunque se haya cambiado en otra ventana.
  useEffect(tomarCajasGuardadas, [])
  const libres = cajas.filter((c) => !cajaDe(s, c.id).turno)
  // Primero la que se le puso a este aparato en Configuración → Aparatos.
  const libre = libres.find((c) => c.id === cajaDeEsteAparato()) ?? libres[0]
  const [tocada, setTocada] = useState(() => cajaQueCobra(s) ?? s.aqui ?? libre?.id ?? null)
  /** La que se tocó, mientras exista. */
  const elegida = cajas.some((c) => c.id === tocada) ? tocada : (cajaQueCobra(s) ?? s.aqui ?? libre?.id ?? null)
  const [reabre, setReabre] = useState(false)
  const [recien, setRecien] = useState<{ id: string; de: string; deshacer: () => void } | null>(null)
  /** `null`: nadie ha tocado la cantidad, y es lo fijo de esa caja. */
  const [tecleado, setEscrito] = useState<string | null>(null)
  // Con el motor puede no haber nada fijado: entonces se escribe, nadie propone una cantidad.
  const escrito = tecleado ?? (MOTOR && !loFijo(elegida) ? '' : paraTeclear(loFijo(elegida)))
  const [teclado, setTeclado] = useState(false)
  // La primera tecla empieza una cantidad nueva; las demás la siguen.
  const [empieza, setEmpieza] = useState(true)
  const [mandando, setMandando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const cifra = useRef<HTMLDivElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  const fondo = Number(escrito || 0)
  const caja = cajas.find((c) => c.id === elegida)
  const suya = elegida === null ? null : cajaDe(s, elegida)
  const turno = suya?.turno ?? null
  const paso = cajas.length ? pasoDe(s, elegida, recien?.id === elegida) : 'faltan'
  const cobra = cajas.find((c) => c.id === cajaQueCobra(s))
  /** La que se ve debajo de la pantalla: la que se va a abrir, o la de este aparato. */
  const aqui = paso === 'elegir' ? elegida : s.aqui
  const abriendo = paso === 'elegir' && teclado
  const sinRed = fallo && !enLinea
  // Con el motor, en qué va lo que se mandó: puede seguir en camino, no haberse podido, o no saberse (site/datos/gesto.ts).
  const gesto = useGesto('abrirTurno', elegida ?? '')
  const enviando = mandando || gesto?.fase === 'enviando'
  const alTraer = useGesto('traerCaja', turno?.folio ?? '')

  const escena = useMemo<Escena>(() => {
    const suCajon = (c: CajaDelNegocio) => cajonDe(c, cajaDe(s, c.id), c.id === aqui)
    const mia = cajas.find((c) => c.id === aqui)
    return {
      aqui: mia ? suCajon(mia) : null,
      ...(paso === 'elegir' && { fondo }),
      pila: cajas.filter((c) => c.id !== aqui).map(suCajon),
      ...(elegida !== null && elegida !== aqui && { asoma: elegida }),
    }
  }, [s, cajas, aqui, paso, fondo, elegida])

  // Al cambiar el paso, sus botones son otros. Si el que se tocó se fue, el foco va al título.
  const antes = useRef(paso)
  useEffect(() => {
    if (antes.current === paso) return
    antes.current = paso
    if (document.activeElement === document.body) titulo.current?.focus({ preventScroll: true })
  }, [paso])
  /** El segundo golpe de un doble toque no es para el botón que acaba de llegar ahí mismo. El primero que le toca, por pronto que sea, sí. */
  const alTocarElPie = useSinSegundoToque(paso)

  /** Se cambió lo que se iba a pedir: el «no se pudo» de antes ya no viene al caso. */
  const otraCosa = () => {
    setFallo(false)
    if (elegida) gestos.olvidarElNo('abrirTurno', elegida)
  }
  const elegir = (id: string) => {
    const c = cajaDe(s, id)
    setTocada(id)
    setRecien(null)
    setTeclado(false)
    otraCosa()
    setEscrito(null)
    setEmpieza(true)
    // Una de este aparato, o una libre sin otra abierta, se pone debajo de la pantalla. Las demás sólo se enseñan.
    if (!c.donde && id !== s.aqui && (c.turno || !cobra)) usarCaja(id)
    momento('opcion')
  }
  const alTocar = (id: string) => {
    if (id !== elegida) elegir(id)
  }

  /** Sin red se dice pronto; con red, sigue. */
  const llega = async () => {
    if (enLinea) return true
    setMandando(true)
    await new Promise((va) => setTimeout(va, SIN_RED))
    setMandando(false)
    setFallo(true)
    momento('error')
    return false
  }
  /** Con el motor: si no pasó, o no se sabe, la nota ya dice por qué y nada de lo que sigue ocurre. */
  const sale = async (hacer: () => Promise<unknown>) => {
    try {
      return (await hacer()) !== false
    } catch (e) {
      if (!esDeGesto(e)) throw e
      momento('error')
      return false
    }
  }
  /** Quien atiende mesas necesita a gerencia para abrir una caja. */
  const puede = persona?.rol === 'caja' || persona?.rol === 'duena'
  const abrir = async () => {
    if (!caja || enviando) return
    const asunto = { que: `Abrir ${caja.nombre}`, cifra: fondo, detalle: 'Fondo con el que empieza el turno' }
    const hacer = async () => {
      usarCaja(caja.id)
      await abrirTurno(fondo, persona?.nombre ?? 'Caja')
    }
    if (MOTOR) {
      if (!(await sale(() => conGerencia(asunto, puede, hacer)))) return
    } else {
      if (!puede && !(await pedirAutorizacion(asunto))) return
      if (!(await llega())) return
      await hacer()
    }
    setTeclado(false)
    momento('turnoAbierto', { desde: cifra.current ?? undefined })
  }
  const traer = async () => {
    if (!caja || !turno || !suya?.donde || mandando) return
    exigir('traerCaja')
    const asunto = { que: `Traer ${caja.nombre} a este aparato`, detalle: `La tiene ${turno.quien} en ${suya.donde}` }
    let deshacer: (() => void) | null
    if (delMotor) {
      const { devolverCaja } = delMotor
      const libre = persona?.rol === 'duena'
      if (!(await sale(() => conGerencia(asunto, libre, () => traerCaja(caja.id))))) return
      // Regresarla también lo autoriza gerencia: mientras no pase, sigue aquí. Lo que no se pudo lo dice un aviso.
      deshacer = () =>
        void conGerencia({ que: `Regresar ${caja.nombre}`, detalle: `Vuelve a ${suya.donde}` }, libre, () => devolverCaja(caja.id)).then((si) => {
          if (!si) return
          setRecien(null)
          momento('deshacer')
        })
    } else {
      if (!(await pedirAutorizacion(asunto))) return
      if (!(await llega())) return
      deshacer = traerCaja(caja.id)
    }
    if (!deshacer) return
    setRecien({ id: caja.id, de: suya.donde, deshacer })
    momento('turnoAbierto', { desde: cifra.current ?? undefined })
  }
  const pulsar = (t: string) => {
    setEscrito((e) => teclear(empieza && t !== 'borrar' ? '' : (e ?? escrito), t))
    setEmpieza(false)
    otraCosa()
  }
  const teclea = (si: boolean) => {
    setTeclado(si)
    setEmpieza(true)
  }

  // En la computadora y la terminal, la cantidad también se escribe sin tocar «Otro». Escape guarda el teclado.
  const oye = useRef<(e: KeyboardEvent) => void>(() => {})
  oye.current = (e) => {
    if (paso !== 'elegir' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], [role="dialog"], [role="menu"]')) return
    if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return
    if (e.key === 'Escape' && teclado) return teclea(false)
    if (!/^\d$/.test(e.key) && !(e.key === 'Backspace' && teclado)) return
    e.preventDefault()
    if (!teclado) setTeclado(true)
    pulsar(e.key === 'Backspace' ? 'borrar' : e.key)
  }
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => oye.current(e)
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  const aCobrar = () => (donde === 'cobrar' ? alSeguir() : navegar('cobrar'))
  const alCorte = (id: string) => {
    usarCaja(id)
    if (donde === 'corte') alSeguir()
    else navegar('corte')
  }

  const dice = ((): Dice => {
    const nombre = caja?.nombre ?? ''
    const dia = turno?.dia ? otroDia(turno.dia, new Date()) : null
    const listo = (
      <>
        <Boton onClick={aCobrar}>Empezar a cobrar</Boton>
        {donde === 'corte' && (
          <Boton tono="secundario" onClick={() => elegida && alCorte(elegida)}>
            Hacer el corte
          </Boton>
        )}
      </>
    )
    const desde = turno && `${dia ? `Desde ${dia.corto}` : `Desde las ${turno.abrio}`}, en ${suya?.donde}.`
    switch (paso) {
      case 'elegir': {
        const fijo = loFijo(elegida)
        const montos = montosDe(MOTOR && !fijo ? 1000 : fijo)
        const dejado = suya?.fondoDejado ?? null
        const delEquipo = suya?.turnoPrevio?.alEquipo ?? suya?.delEquipo
        const falta = dejado === null ? 0 : centavos(fondo - dejado)
        /** Contra lo que dejó el último corte, si no es lo mismo. */
        const dejo = dejado === null || cuadra(falta) ? '' : fondo === fijo ? `El último corte dejó ${enDinero(dejado)}.` : `${falta < 0 ? 'Faltan' : 'Sobran'} ${enDinero(Math.abs(falta))} contra lo que se dejó.`
        const previo = suya?.turnoPrevio
        const seReabre = previo && !previo.dia && (cuadra(falta) || fondo === fijo)
        return {
          antes: `${nombre} abre con`,
          grande: <Tecleada texto={vistoDe(escrito)} apagada={!escrito} className="ac-cifra" />,
          lee: `${nombre} abre con ${enDinero(fondo)}`,
          pie: (
            <>
              <div
                // Con «Otro» ya elegido, tocarlo otra vez vuelve a sacar el teclado.
                onClick={(e) => e.target instanceof Element && e.target.closest('button')?.textContent === 'Otro' && !teclado && teclea(true)}
              >
                <Segmentado
                  etiqueta="Fondo de caja"
                  opciones={[...montos.map((m) => ({ value: String(m), label: enDinero(m) })), { value: 'otro', label: 'Otro' }]}
                  valor={teclado || !montos.includes(fondo) ? 'otro' : String(fondo)}
                  alCambiar={(v) => {
                    if (v === 'otro') return teclea(true)
                    setTeclado(false)
                    otraCosa()
                    setEscrito(paraTeclear(Number(v)))
                    setEmpieza(true)
                  }}
                />
              </div>
              {gesto?.fase === 'nose' ? (
                // No se ofrece abrirla otra vez hasta saber si ya se abrió.
                <Boton onClick={() => void sale(gestos.revisar)}>Revisar</Boton>
              ) : (
                <Boton disabled={!escrito} aria-busy={enviando || undefined} onClick={abrir}>
                  {sinRed || gesto?.fase === 'no' ? 'Reintentar' : `Abrir ${nombre.length > NOMBRE_LARGO ? 'esta caja' : nombre}`}
                </Boton>
              )}
            </>
          ),
          nota: sinRed ? (
            <b role="alert">No se abrió. No hay conexión.</b>
          ) : gesto && gesto.fase !== 'enviando' ? (
            <b role="alert">
              {gesto.fase === 'no' ? 'No se abrió.' : 'No sabemos si se abrió.'} {gesto.porque}
            </b>
          ) : seReabre ? (
            <>
              {delEquipo && `${aparte(delEquipo)} `}
              {dejo && `${dejo} `}El turno de {corto(previo.quien)} ya se cerró.{' '}
              <button type="button" className="ac-enlace" onClick={() => setReabre(true)}>
                Reabrirlo
              </button>
            </>
          ) : (
            [delEquipo && aparte(delEquipo), dejo].filter(Boolean).join(' ') || null
          ),
        }
      }
      case 'abierta':
        // A quien no le toca saber con cuánto, sólo que ya se puede cobrar.
        if (turno?.sinFondo) return { antes: `${nombre} ya está`, grande: 'Abierta', letras: 'Abierta', despues: [`${turno.quien}, ${turno.abrio}`], pie: listo, lee: `${nombre} ya está abierta` }
        return {
          antes: `${nombre} abrió con`,
          grande: <Tecleada texto={vistoDe(paraTeclear(turno?.fondo ?? 0))} className="ac-cifra" />,
          despues: [`${turno?.quien}, ${turno?.abrio}`],
          pie: listo,
          lee: `${nombre} abrió con ${enDinero(turno?.fondo ?? 0)}`,
        }
      case 'ocupada': {
        const mia = cajas.find((c) => c.id === s.aqui)
        const quien = corto(turno?.quien ?? '')
        return {
          antes: `${nombre} la tiene`,
          grande: quien,
          letras: quien,
          despues: [desde, 'Si la traes, allá ya no se cobra.'],
          lee: `${nombre} la tiene ${turno?.quien}`,
          pie: (
            <>
              {alTraer?.fase === 'nose' ? (
                <Boton onClick={() => void sale(gestos.revisar)}>Revisar</Boton>
              ) : (
                <Boton aria-busy={mandando || alTraer?.fase === 'enviando' || undefined} onClick={traer}>
                  {sinRed || alTraer?.fase === 'no' ? 'Reintentar' : 'Traer a este aparato'}
                </Boton>
              )}
              {mia && (
                <Boton tono="secundario" onClick={() => elegir(mia.id)}>
                  Usar {mia.nombre}
                </Boton>
              )}
            </>
          ),
          nota: sinRed ? (
            <b role="alert">No se trajo. No hay conexión.</b>
          ) : alTraer && alTraer.fase !== 'enviando' ? (
            <b role="alert">
              {alTraer.fase === 'no' ? 'No se trajo.' : 'No sabemos si se trajo.'} {alTraer.porque}
            </b>
          ) : null,
        }
      }
      case 'traida':
        return {
          antes: `${nombre} ya está`,
          grande: 'Aquí',
          letras: 'Aquí',
          despues: [
            <>
              {recien?.de} se quedó sin caja.{' '}
              <button
                type="button"
                className="ac-enlace"
                onClick={() => {
                  recien?.deshacer()
                  if (delMotor) return
                  setRecien(null)
                  momento('deshacer')
                }}
              >
                Deshacer
              </button>
            </>,
          ],
          pie: listo,
          lee: `${nombre} ya está aquí`,
        }
      case 'ayer':
        return {
          antes: `${nombre} sigue abierta desde`,
          grande: dia?.grande,
          letras: dia?.grande,
          despues: [`La abrió ${turno?.quien} ${dia?.completo}.`, 'Haz su corte antes de cobrar.'],
          lee: `${nombre} sigue abierta desde ${dia?.corto}`,
          pie: (
            <>
              <Boton onClick={() => elegida && alCorte(elegida)}>Hacer el corte</Boton>
              {libre && !cobra && (
                <Boton tono="secundario" onClick={() => elegir(libre.id)}>
                  Usar {libre.nombre}
                </Boton>
              )}
            </>
          ),
        }
      case 'espera': {
        const quien = turno ? corto(turno.quien) : 'Libre'
        return {
          antes: turno ? `${nombre} la tiene` : `${nombre} está`,
          grande: quien,
          letras: quien,
          despues: [...(desde ? [desde] : []), `Haz el corte de ${cobra?.nombre} para ${turno ? 'traerla' : 'abrirla'}.`],
          lee: turno ? `${nombre} la tiene ${turno.quien}` : `${nombre} está libre`,
          pie: (
            <>
              <Boton onClick={() => cobra && alCorte(cobra.id)}>Hacer el corte</Boton>
              <Boton tono="secundario" onClick={() => cobra && elegir(cobra.id)}>
                Seguir en {cobra?.nombre}
              </Boton>
            </>
          ),
        }
      }
      case 'faltan':
        return { antes: s.sinCajas ? 'Las cajas' : 'Trayendo las cajas', grande: s.sinCajas ? 'No se ven' : 'Un momento', letras: 'Un momento', despues: s.sinCajas ? [s.sinCajas] : undefined, lee: s.sinCajas ?? 'Trayendo las cajas' }
      case 'llenas': {
        const cuantas = `${cajas.length} de ${cajas.length}`
        // Con una sola no sale la lista: este botón es su renglón, y hace lo mismo que tocar su cajón.
        const sola = cajas.length === 1 ? cajas[0] : undefined
        return {
          antes: 'Cajas abiertas',
          grande: cuantas,
          letras: cuantas,
          despues: ['Trae una a este aparato,', 'o haz el corte de alguna para abrir otra.'],
          lee: `${cuantas} cajas abiertas`,
          pie: sola && <Boton onClick={() => alTocar(sola.id)}>Traer {sola.nombre.length > NOMBRE_LARGO ? 'esta caja' : sola.nombre}</Boton>,
        }
      }
    }
  })()

  return (
    <div className="ac" data-paso={paso} data-teclado={abriendo ? '' : undefined} data-sola={cajas.length === 1 ? '' : undefined}>
      <figure className="ac-mostrador">
        <Mostrador escena={escena} alTocar={alTocar} />
      </figure>
      <Suelta i={0} className="ac-cabeza">
        <h1 ref={titulo} tabIndex={-1}>{donde === 'corte' && paso !== 'elegir' ? 'Cajas' : 'Abrir caja'}</h1>
      </Suelta>
      <Suelta i={1} className="ac-dice">
        <p className="sr-only" role="status">
          {dice.lee}
        </p>
        <p className="ac-antes">
          <span key={dice.antes} className="a-cambia">
            {dice.antes}
          </span>
        </p>
        <div ref={cifra} data-larga={(turno?.fondo ?? fondo) >= CIFRA_LARGA ? '' : undefined} className={cx('ac-grande', dice.letras && 'ac-palabra')} style={dice.letras ? vars({ '--letras': dice.letras.length }) : undefined}>
          <Cambia key={dice.letras ?? 'cifra'}>{dice.grande}</Cambia>
        </div>
        {dice.despues && (
          <p className="ac-despues">
            {dice.despues.map((f, i) => (
              <span key={i}>{f}</span>
            ))}
          </p>
        )}
        {dice.pie && (
          <Cambia key={paso} className="ac-pie" onClickCapture={alTocarElPie}>
            {dice.pie}
          </Cambia>
        )}
        {dice.nota && <p className="ac-nota">{dice.nota}</p>}
      </Suelta>
      {abriendo ? (
        <Tarjeta i={2} hueco="ac-lista-hueco" className="ac-teclado">
          <Teclado entero etiqueta="Fondo de caja" alPulsar={pulsar} />
        </Tarjeta>
      ) : (
        cajas.length > 1 && <Lista s={s} cajas={cajas} elegida={elegida} aqui={aqui} alElegir={elegir} />
      )}
      {elegida && <HojaReabrir abierta={reabre} alCerrar={() => setReabre(false)} caja={elegida} />}
    </div>
  )
}
