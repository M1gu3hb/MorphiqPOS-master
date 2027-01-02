import type { SesionEnPantalla } from '@morphiqpos/contracts'

import { PRONTO } from '~/data/aguante'
import { COMPAS } from '~/data/compas'
import { esDeLlevar } from '~/data/llevar'
import { avisar } from '~/ui/aviso'

import { alCambiarConexion, hayRed, ponerContesta } from '../idavuelta'
import { personaActual, puerta, relevar, salir } from '../persona'
import { rutaActual } from '../router'
import { alCambiarEnOtraPestana, prepararAcceso } from './acceso-servidor'
import { prepararAlmacen } from './almacen-editado'
import { traerAlmacen } from './almacen-vivo'
import { traerAparatos } from './aparatos-vivos'
import { cuidarLaVoz, empezarAvisos, mandarAvisos, traerAvisos } from './avisos-vivos'
import { prepararCajas } from './cajas-ajustes'
import { empezarCajas, noHayCajas, traerCajas, traerPrevio } from './cajas-vivas'
import { prepararCartaEditada, traerLoQueSeEdita } from './carta-editada'
import { prepararAjustes } from './cocina-ajustes'
import { empezarCocina, mandarToques, noHayComandas, traerCocina } from './cocina-viva'
import { empezarCorte, traerCorte } from './corte-vivo'
import { empezarFrecuentes } from './frecuentes-vivos'
import { prepararImagenes } from './subir-imagen'
import { empezarTickets, ponerAlDiaLasVentas } from './tickets-vivos'
import { traerDatos } from './datos-vivos'
import { moverLaDemostracion } from './demostracion-viva'
import { traerElDia } from './dia-vivo'
import { REVISA, SE_ASOMA, seDuerme } from './descanso'
import { olvidarEspejo } from './espejo'
import { estado, sesion } from './estado'
import { esDeGesto, olvidarGestos } from './gesto'
import { hayDudas, hayQuePreguntar, recordarDudas, revisar, terminoLaSesion } from './intentos'
import { demostracion, esDelOtroLado } from './lado'
import { atenderLoMio } from './lo-mio'
import { elHorarioDeAqui, olvidarLoTocado, ponerLugar, recordarLugar, versionDeAqui } from './lugar'
import { hayDelNegocio, prepararNegocio, traerNegocio } from './negocio-del-motor'
import { traerEspera } from './espera-viva'
import { traerElPortal, tocaElPortal } from './al-ver-el-portal'
import { dedo } from './dedo'
import { menuQueDetiene } from './menu-abierto'
import { empezarSalon, noHayMesas, pasoUnMinuto, traerMesas } from './mesas-vivas'
import { empezarLlevar, traerPedidos } from './llevar-vivos'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { cartaAlDia, empezarOrdenes, hayPorGuardar, mandarLoFormado, traerOrdenes } from './ordenes-vivas'
import { empezarPersonas, meLlamoDeOtroModo, traerPersonas } from './personas-vivas'
import { empezarEnElOtro } from './otro-negocio'
import { faltaParaLaSiguiente, negocioEnElPulso, pulsar } from './pulso'
import { traerRegistros } from './registros-vivos'
import { personaDeSesion } from './puestos'
import { anotarLoAprobado, avisarDeLasTarjetas } from './tarjeta-viva'
import { Todavia } from './todavia'
import { empezarVenta, tocaTraerVenta, traerVenta } from './ventas-vivas'

// EL VIGÍA: con el motor encendido, mientras alguien está dentro, le pregunta al servidor qué cambió. Es lo que en la
// demostración hace la cocina simulada (site/cocina-simulada.ts).
//
// · Cada pocos segundos, las mesas y las comandas (Cocina, sólo sus comandas); la caja, más espaciado: cambia dos veces al día. Con la pestaña escondida, nada; al volver la pantalla o la red, de inmediato.
// · Quién entró lo dice la cookie, no la pantalla: se pregunta al recargar, al volver y cuando otra pestaña entra o sale.
//   Si ya no vale, la pantalla vuelve a la entrada; si es de otra persona, pasa a ser suya.
// · Preguntar no es usar: si nadie ha tocado nada desde la vez pasada, se dice, y la sesión de gerencia vence a su hora
//   aunque las mesas sigan a la vista. Tocar la pantalla sí cuenta, aunque lo tocado no le pida nada al servidor.
// · Lo que llega no le arranca a nadie lo que está tocando: espera a que suelte.

/** Cada cuánto se preguntan las mesas y las comandas (ms), y lo demás de la vuelta con ellas (datos/pulso.ts). */
const CADA = COMPAS
/** Cada cuánto, además, cómo están las cajas: así la que abrió otro aparato se ve aquí sin tocar nada (ms). */
const CADA_CAJA = 3 * CADA - 500
/** Si no contesta, cada vez se espera más, hasta esto (ms): con el Wi-Fi puesto nadie avisa que volvió, y en Cocina hay quien espera. */
const SIN_RESPUESTA_LO_MAS = 15_000
/** Lo que cambia de vez en cuando, y lo que contestó que no: cada cuánto se vuelve a preguntar (ms). */
const LO_MAS = 60_000
/** Seguidas sin contestar para decir «Sin conexión»: una sola puede ser un tropiezo. */
const SIN_CONTESTAR = 2
/** Lo más que lo ajeno espera a que alguien suelte lo que está tocando (ms). */
const AGUANTA = 15_000

/** Donde se abre la caja y se hace su corte. */
const CON_CORTE: ReadonlySet<string> = new Set(['corte', 'cobrar'])

const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))

/** Antes de pintar: de qué restaurante es y, si alguien ya estaba dentro, sus mesas como las recuerda la pestaña. */
export function prepararMotor() {
  prepararAcceso()
  prepararAjustes()
  prepararCajas()
  prepararNegocio()
  prepararImagenes()
  prepararCartaEditada()
  prepararAlmacen()
  recordarLugar()
  const persona = personaActual()
  if (!persona) return
  empezarSalon(persona)
  empezarCajas(persona)
  empezarVenta()
  empezarCorte(persona)
  empezarTickets(persona)
  empezarPersonas(persona)
  empezarOrdenes(persona)
  empezarLlevar()
  empezarCocina(persona)
  empezarFrecuentes(persona)
  recordarDudas()
}

export function arrancarMotor() {
  let vivo = true
  let reloj = 0
  let minutero = 0
  let fallos = 0
  let preguntando = false
  let otraVez = false
  /** Quien acaba de teclear su PIN no hace falta preguntarlo; quien recargó, sí. */
  let quienEs = puerta().fase === 'dentro'
  let hubo = hayRed()
  let yaDicho = ''
  /** Cuándo llegaron las cajas por última vez. */
  let cajas = -CADA_CAJA
  /** Hasta cuándo no preguntar por las comandas: contestó que esta persona o este negocio no las ven. */
  let sinCocina = 0
  /** Lo mismo con la lista de espera. */
  let sinEspera = 0
  /** Y con el corte, que además se pide tan espaciado como las cajas. */
  let corte = -CADA_CAJA
  /** Y con la carta, en Cocina. */
  let sinCarta = 0
  /** Cuándo llegó por última vez lo que el negocio dice de sí mismo: cambia muy de vez en cuando. */
  let negocio = -LO_MAS
  /** La versión por la que ya se pidió: con la misma no se pide otra vez. */
  let porCual = ''
  /** Y a quién se avisa y con qué suena. */
  let avisos = -LO_MAS
  /** Hasta cuándo este aparato no se cuenta: el servidor contestó que no. */
  let sinLoMio = 0

  // ── Lo que se está tocando ──
  const suDedo = dedo()
  /** El negocio cerró y no hay nada vivo: no pregunta, hasta que alguien la toque o regrese a ella (datos/descanso.ts). */
  let dormida = false
  /** Cuándo empezó la última vuelta. */
  let ultima = 0
  // Cocina no se duerme: nadie la toca, y es la que avisa de un pedido fuera de hora.
  const puedeDormir = () => rutaActual() !== 'cocina' && personaActual()?.rol !== 'cocina' && seDuerme({ horario: elHorarioDeAqui(), vivo: estado, quieta: suDedo.quieta(), cuando: new Date() })
  const toca = (e: Event) => {
    suDedo.toca(e)
    if (dormida) yaMismo(false)
    dormida = false
  }
  let toquesContados = 0
  const TOQUES = ['pointerdown', 'pointerup', 'pointercancel', 'keydown'] as const
  const tocando = () => suDedo.puesto() || menuQueDetiene()
  async function cuandoSuelte() {
    const t0 = performance.now()
    while (vivo && tocando() && performance.now() - t0 < AGUANTA) await esperar(150)
  }

  // ── Preguntar ──
  const programar = (ms: number) => {
    window.clearTimeout(reloj)
    if (vivo && !document.hidden && hayRed()) reloj = window.setTimeout(() => void vuelta(), ms)
  }
  const yaMismo = (quien: boolean) => {
    quienEs ||= quien
    if (preguntando) otraVez = true
    else programar(0)
  }

  async function vuelta() {
    const { fase, persona } = puerta()
    if (fase === 'entrando') return programar(400)
    if (fase !== 'dentro' || !persona || preguntando) return
    if (demostracion().cambiando) return programar(400)
    if (dormida && !quienEs && puedeDormir() && performance.now() - ultima < SE_ASOMA) return programar(REVISA)
    preguntando = true
    ultima = performance.now()
    let sigue = CADA
    try {
      await preguntar()
      dormida = puedeDormir()
      sigue = faltaParaLaSiguiente()
      fallos = 0
      yaDicho = ''
    } catch (e) {
      // Lo que contestó tarde, cuando ya salió o entró alguien más, no es de quien está ahora.
      if (sigueSiendo(persona.id)) sigue = alFallar(e, sigue)
    }
    preguntando = false
    programar(otraVez ? 0 : sigue)
    otraVez = false
  }

  // Al pasar al otro negocio de la demostración la sesión de antes se cierra: que ésa diga que no, no saca a nadie.
  const sigueSiendo = (id: string) => vivo && puerta().fase === 'dentro' && personaActual()?.id === id && !demostracion().cambiando

  async function preguntar() {
    let persona = personaActual()!
    const van = suDedo.toques()
    let sola = van === toquesContados
    if (quienEs || meLlamoDeOtroModo()) {
      const { datos } = await pedir<SesionEnPantalla>('sesion', {}, { sola, seRepite: true })
      if (!sigueSiendo(persona.id)) return
      quienEs = false
      const real = personaDeSesion(datos)
      if (!real) return salir()
      if (esDelOtroLado(datos.demostracion)) return empezarEnElOtro(datos)
      ponerLugar(datos)
      // Es otra persona, o la misma con otro nombre: sus mesas y su caja se reconocen por él.
      if (real.id !== persona.id || real.nombre !== persona.nombre) {
        const esOtra = real.id !== persona.id
        relevar(real)
        empezarSalon(real)
        empezarCajas(real)
        empezarVenta()
        empezarCorte(real)
        empezarTickets(real)
        empezarPersonas(real)
        empezarOrdenes(real)
        empezarLlevar()
        empezarCocina(real)
        if (esOtra) {
          olvidarEspejo()
          olvidarGestos()
          olvidarLoTocado()
          empezarAvisos()
        }
        recordarDudas()
        cajas = -CADA_CAJA
        negocio = -LO_MAS
        avisos = -LO_MAS
        sinLoMio = 0
        sinCocina = 0
        sinEspera = 0
        corte = -CADA_CAJA
        sinCarta = 0
        persona = real
      }
    }
    // La orden que se quedó formada, primero que nada: sale en el orden en que se tocó, y ella misma aclara lo que dejó en duda.
    await mandarLoFormado()
    // Una tarjeta que ya pasó y no está en su cuenta: se anota con su misma clave, antes de que nadie la vuelva a cobrar.
    if (persona.rol !== 'cocina') await anotarLoAprobado()
    await mandarAvisos()
    // Las que siguen en la terminal, si el servidor no lo sabe todavía. No detiene a lo demás.
    if (persona.rol !== 'cocina') void avisarDeLasTarjetas(sola)
    // Lo que se quedó sin respuesta va primero: hay alguien esperando a saber si pasó.
    if (hayQuePreguntar() && !hayPorGuardar()) await revisar().catch((e: unknown) => {
      if (!esDeGesto(e)) throw e
    })
    // Lo que se tocó en Cocina sin red va antes de preguntar cómo está.
    await mandarToques().catch((e: unknown) => {
      // El servidor tropezó con uno: se repite en la siguiente vuelta, y mientras se sigue viendo lo demás.
      if (!(e instanceof FalloMotor) || ![SERVIDOR, 'COMANDO_EN_CURSO'].includes(e.codigo)) throw e
    })
    // Todo lo que sigue, en una sola llamada. Si alguien había tocado algo, ésa ya lo contó como uso.
    if (await pulsar(persona.id, sola)) {
      toquesContados = van
      sola = true
    }
    if (!sigueSiendo(persona.id)) return
    void elNegocio(sola)
    void losAvisos(sola)
    void loMio()
    if (persona.rol === 'cocina') {
      // Juntas: «Agotados» no espera a las comandas, ni al revés.
      const carta = laCarta(sola)
      await traerCocina(cuandoSuelte, sola)
      await carta
    } else {
      const comandas = performance.now() >= sinCocina ? lasComandas(sola) : undefined
      const antes = performance.now() - cajas >= CADA_CAJA ? lasCajas(sola) : undefined
      // Primero la caja y luego las mesas: Cobrar no alcanza a decir «Abrir caja» si ya hay una abierta.
      await traerMesas(async () => {
        await antes
        await cuandoSuelte()
      }, sola)
      await comandas
      await laCarta(sola)
      await traerLoQueSeEdita(sola)
      await traerAlmacen(sola)
      // Quién espera mesa sólo se ve en Mesas.
      if (rutaActual() === 'mesas') await laEspera(sola)
      if (tocaTraerVenta()) await losAjustes(sola)
      if (CON_CORTE.has(rutaActual())) await elCorte(sola)
      if (rutaActual() === 'dashboard') await elDia(sola)
      if (rutaActual() === 'ventas') await lasVentas(sola)
      if (rutaActual() === 'personas') await lasPersonas(sola)
      if (rutaActual() === 'registros') await losRegistros(sola)
      if (tocaElPortal(rutaActual())) await traerElPortal(rutaActual(), sola)
      if (rutaActual() === 'datos') await losDatos(sola)
      if (rutaActual() === 'aparatos') await losAparatos(sola)
      // Y lo de la pantalla que se está viendo: la cuenta de la mesa, o las bolsas.
      await traerOrdenes(cuandoSuelte, sola)
      if (rutaActual() === 'para-llevar' || esDeLlevar(estado.mesa)) await traerPedidos({ cuando: cuandoSuelte, sola })
    }
    if (!(await moverLaDemostracion())) quienEs = true
    toquesContados = van // Ya llegó: esos toques el servidor los contó como uso.
  }

  /** Quien atiende también las ve, en sus mesas y en Cocina. Si no llegan, lo mismo le pasa a las mesas y ahí se atiende. */
  async function lasComandas(sola: boolean) {
    try {
      await traerCocina(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) return
      sinCocina = performance.now() + LO_MAS
      noHayComandas(e.message)
    }
  }

  /**
   * Cómo se llama, dónde está, qué dice su ticket y cómo se ve. En cuanto el pulso dice que cambió, y si no, de vez en cuando. No detiene a
   * las mesas: mientras, se ve lo que este aparato recuerda.
   */
  async function elNegocio(sola: boolean) {
    const dice = negocioEnElPulso()
    // Ya se ve la que dice el pulso: si luego regresa a una de antes, esa también se pide.
    if (dice === versionDeAqui()) porCual = ''
    const [antes, conCual] = [negocio, porCual]
    const cambio = !!dice && dice !== versionDeAqui() && dice !== conCual
    if (!hayDelNegocio() && !cambio && performance.now() - antes < LO_MAS) return
    negocio = performance.now()
    // La que se pide sólo porque ya pasó un rato no cuenta: puede traer otra más nueva.
    if (cambio) porCual = dice
    try {
      await traerNegocio(sola)
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) [negocio, porCual] = [antes, conCual]
    }
  }

  /** A quién se avisa y con qué suena. Donde se cambian, en cada vuelta: otra persona puede estar cambiándolos. No detiene a lo demás. */
  async function losAvisos(sola: boolean) {
    const antes = avisos
    if (rutaActual() !== 'avisos' && performance.now() - antes < LO_MAS) return
    avisos = performance.now()
    try {
      await traerAvisos(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) avisos = antes
    }
  }

  /** Desde Cocina también se marca lo que se acabó: ahí se ve la carta de ahora. A quien no le toca verla no se le ofrece. */
  async function laCarta(sola: boolean) {
    if (rutaActual() !== 'cocina' || performance.now() < sinCarta) return
    try {
      await cartaAlDia(sola)
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) return
      sinCarta = performance.now() + LO_MAS
    }
  }

  /** La lista de espera no detiene a lo demás: si no llega se vuelve a pedir, y si contestó que no, más espaciado. */
  async function laEspera(sola: boolean) {
    if (performance.now() < sinEspera) return
    try {
      await traerEspera(sola)
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) return
      sinEspera = performance.now() + LO_MAS
    }
  }

  /** Cómo va el corte, donde se ve; y de quién fue el último de aquí, donde se puede reabrir. Tampoco detiene a lo demás. */
  async function elCorte(sola: boolean) {
    if (performance.now() - corte < CADA_CAJA || personaActual()?.rol === 'mesero') return
    const antes = corte
    corte = performance.now()
    try {
      if (rutaActual() === 'corte') await traerCorte(cuandoSuelte, sola)
      await traerPrevio(sola)
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) corte = antes
    }
  }

  /** La lista y el ticket que se está viendo. Si no llegan, se sigue viendo lo de antes; si nunca llegaron, la pantalla dice por qué. */
  async function lasVentas(sola: boolean) {
    try {
      await ponerAlDiaLasVentas(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** Cómo va el día, mientras se ve: en cada vuelta, dentro de la misma llamada. Si no llega se sigue viendo lo de antes, con su hora. */
  async function elDia(sola: boolean) {
    try {
      await traerElDia({ cuando: cuandoSuelte, sola })
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** Lo que ha pasado, mientras se ve. Si no llega se sigue viendo lo de antes. */
  async function losRegistros(sola: boolean) {
    try {
      await traerRegistros(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** Este aparato dice qué tiene conectado, y prueba lo que le pidan desde otro. */
  async function loMio() {
    if (performance.now() < sinLoMio) return
    try {
      await atenderLoMio()
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
      if (![SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) sinLoMio = performance.now() + LO_MAS
    }
  }

  /** Los aparatos, mientras se ven. */
  async function losAparatos(sola: boolean) {
    try {
      await traerAparatos(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** Cuánto hay de cada cosa, mientras se ve. */
  async function losDatos(sola: boolean) {
    try {
      await traerDatos(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** El equipo, mientras se ve. Si no llega se sigue viendo el de antes; si nunca llegó, la pantalla dice por qué. */
  async function lasPersonas(sola: boolean) {
    try {
      await traerPersonas(cuandoSuelte, sola)
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** Si no llegan, lo mismo le pasa a las mesas y ahí se atiende. Si contestó que no, se queda dicho donde se abre la caja. */
  async function lasCajas(sola: boolean) {
    try {
      await traerCajas(cuandoSuelte, sola)
      cajas = performance.now()
    } catch (e) {
      if (!(e instanceof FalloMotor) || [SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)) return
      cajas = performance.now()
      noHayCajas(e.message)
    }
  }

  /** Con los de antes se puede cobrar: el servidor revisa cada cobro con los suyos. */
  async function losAjustes(sola: boolean) {
    try {
      await traerVenta({ sola })
    } catch (e) {
      if (!(e instanceof FalloMotor)) throw e
    }
  }

  /** Qué se hace con cada «no», y cuánto se espera para volver a preguntar. */
  function alFallar(e: unknown, sigue: number): number {
    const codigo = e instanceof FalloMotor ? e.codigo : SERVIDOR
    if (!(e instanceof FalloMotor)) console.error(e)
    if (codigo === 'NO_AUTENTICADO') {
      terminoLaSesion()
      return sigue
    }
    if (codigo === SIN_RESPUESTA || codigo === SERVIDOR) {
      fallos++
      if (fallos >= SIN_CONTESTAR) ponerContesta(false)
      // Se perdió una sola pregunta: se repite pronto. Si tronó, o era algo que se guardaba, se le deja respirar.
      if (fallos === 1 && e instanceof FalloMotor && e.mas.otraPronto) return PRONTO
      return Math.min(SIN_RESPUESTA_LO_MAS, sigue * 2 ** fallos)
    }
    // Contestó que no (su puesto, su plan, su sucursal, el código del sitio): se dice una vez, con sus palabras.
    const enCocina = personaActual()?.rol === 'cocina'
    const porque = e instanceof Error && e.message ? e.message : `El servidor no dio las ${enCocina ? 'comandas' : 'mesas'}.`
    if (porque !== yaDicho) {
      yaDicho = porque
      if (enCocina) noHayComandas(porque)
      else noHayMesas(porque)
      avisar({ titulo: `No se pueden ver las ${enCocina ? 'comandas' : 'mesas'}`, detalle: porque, tono: 'alerta' })
    }
    return LO_MAS
  }

  // ── Cuándo, además de cada pocos segundos ──
  const alVerse = () => {
    suDedo.suelta()
    if (document.hidden) return window.clearTimeout(reloj)
    pasoUnMinuto()
    yaMismo(true)
  }
  const alaRed = () => {
    const hay = hayRed()
    if (hay && !hubo) yaMismo(false)
    hubo = hay
  }
  const minuto = () => {
    if (!document.hidden && !tocando()) pasoUnMinuto()
    minutero = window.setTimeout(minuto, 60_050 - (Date.now() % 60_000))
  }

  // ── Lo que todavía no se guarda, y lo que no se pudo y la pantalla no dijo ──
  const loQueFalta = (e: ErrorEvent | PromiseRejectionEvent) => {
    const error: unknown = 'reason' in e ? e.reason : e.error
    if (!(error instanceof Todavia) && !esDeGesto(error)) return
    e.preventDefault()
    avisar({ titulo: error.titulo, detalle: error.detalle, tono: 'alerta' })
  }

  TOQUES.forEach((t) => window.addEventListener(t, toca, { capture: true, passive: true }))
  document.addEventListener('visibilitychange', alVerse)
  window.addEventListener('error', loQueFalta)
  window.addEventListener('unhandledrejection', loQueFalta)
  const sinRed = alCambiarConexion(alaRed)
  const sinPestanas = alCambiarEnOtraPestana(() => yaMismo(true))
  const sinVoz = cuidarLaVoz()
  recordarDudas()
  programar(quienEs || hayDudas() || !sesion().comandasDelMotor?.llegaron ? 0 : CADA)
  minuto()

  return () => {
    vivo = false
    window.clearTimeout(reloj)
    window.clearTimeout(minutero)
    TOQUES.forEach((t) => window.removeEventListener(t, toca, { capture: true }))
    document.removeEventListener('visibilitychange', alVerse)
    window.removeEventListener('error', loQueFalta)
    window.removeEventListener('unhandledrejection', loQueFalta)
    sinRed()
    sinPestanas()
    sinVoz()
  }
}
