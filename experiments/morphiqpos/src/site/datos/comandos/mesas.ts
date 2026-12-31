import type { MesaDelSalon } from '@morphiqpos/contracts'

import { conGente, unionDe, type Union } from '~/data/grupos'
import { deHora, horaDentro } from '~/data/horas'
import type { Mapa } from '~/data/mapa'
import { nombreLimpio } from '~/data/personal'
import { MESEROS } from '~/data/restaurante'
import type { Mesa } from '~/data/salon'
import { momento } from '~/momentos'
import { avisar } from '~/ui/aviso'

import { personaActual } from '../../persona'
import type { Puerto } from '../../sesion'
import { traerEspera } from '../espera-viva'
import { estado, nombreDeMesa, type EnEspera } from '../estado'
import { despues, NoSePudo } from '../gesto'
import { cambiarMapa, empezarAGuardar, traerMapa, type CambiosDelMapa } from '../guardar-mapa'
import { abreHoy, empleoDe, idDeMesa, mesaDelMotor, traerMesas } from '../mesas-vivas'
import { Todavia } from '../todavia'
import { comando, porConectar } from './comando'

// Abrir, soltar, unir, mover, reservar y el mapa. Entrega 2. Lo que se manda sale de lo último que dijo el servidor de cada
// mesa (su cuenta, su reserva, su llamada); si mientras tanto cambió, el servidor dice que no y la pantalla se pone al día.
//
// `sobre` es el número de la mesa: dos toques en la misma son un gesto, y dos mesas no se esperan entre ellas. Ni `sobre`, ni
// `si`, ni `no` llevan a nombre de quién está una reserva: se quedan guardados en el aparato mientras no se sepa si pasó.

const luego = () => traerMesas()
const SIN_EQUIPO = 'Todavía no llega la lista del equipo. Inténtalo otra vez.'
const YA_NO = (n: number, que: string) => new NoSePudo(que, `${nombreDeMesa(n)} cambió mientras tanto. Revisa cómo está.`, 'YA_NO_ESTA')

/** Lo que el servidor dijo de esa mesa. Si ya no está, no se manda nada. */
function laDe(n: number, no: string) {
  const m = mesaDelMotor(n)
  if (!m) throw YA_NO(n, no)
  return m
}
export function cuentaDe(n: number, no: string) {
  const { cuenta } = laDe(n, no)
  if (!cuenta) throw YA_NO(n, no)
  return cuenta
}
function reservaDe(n: number, no: string) {
  const { id, reserva } = laDe(n, no)
  if (!reserva) throw YA_NO(n, no)
  return { mesaId: id, reservaId: reserva.id }
}

/**
 * A nombre de quién se abre. Quien atiende mesas abre las suyas, y eso el servidor ya lo sabe. La caja y la gerencia lo dicen
 * siempre, también si es a su propio nombre: sin decirlo, queda de quien la tiene de fijo. La que no es de nadie, de quien la abre.
 */
function aNombreDe({ deFijo }: Pick<MesaDelSalon, 'deFijo'>, mesero: number, no: string): string | undefined {
  const quien = MESEROS[mesero]
  if (quien?.nadie || (mesero === 0 && personaActual()?.rol === 'mesero')) return undefined
  if (deFijo && nombreLimpio(deFijo.nombre) === quien?.nombre) return deFijo.id
  const id = empleoDe(mesero)
  if (id || (mesero === 0 && !deFijo)) return id
  // Se escogió a alguien y no se sabe cuál es su id: a nombre de otra persona no es lo que pidieron.
  throw new NoSePudo(no, SIN_EQUIPO, 'SIN_EQUIPO')
}

export const mesas = () => {
  // ─── Abrir y soltar ───
  const abrir = comando('abrirMesa', {
    ruta: 'abrir-mesa',
    nombre: 'mesa.abrir',
    /** `mesero`: su lugar en la lista; el primero es quien entró. Quien la apartó se sienta solo. `aunqueReservada`: alguien dijo que sí. */
    arma: (n: number, personas: number, mesero: number, aunqueReservada?: boolean) => {
      const no = `${nombreDeMesa(n)} no se abrió`
      const m = laDe(n, no)
      const meseroId = aNombreDe(m, mesero, no)
      return { sobre: String(n), cuerpo: { mesaId: m.id, personas, ...(meseroId && { meseroId }), ...(aunqueReservada && { aunqueReservada }) }, si: `${nombreDeMesa(n)} se abrió`, no }
    },
    luego,
  })
  /**
   * La que reservaron en línea para más tarde se ve libre, y el servidor avisa si los que llegan la alcanzarían. Quien atiende decide:
   * lo dice el aviso, y ahí mismo se puede abrir. No es que haya pasado: contesta que no.
   */
  const abrirMesa = (n: number, personas: number, mesero: number, _reserva?: unknown): Promise<void> =>
    abrir(n, personas, mesero).catch((e: unknown) => {
      if (!(e instanceof NoSePudo) || e.codigo !== 'MESA_NO_DISPONIBLE' || !mesaDelMotor(n)?.enLinea?.length) throw e
      avisar({
        titulo: e.titulo,
        detalle: e.detalle,
        tono: 'alerta',
        accion: { texto: 'Abrir de todos modos', alHacer: () => despues(abrir(n, personas, mesero, true), () => momento('abrirMesa')) },
      })
      return false as unknown as void
    })
  const liberar = comando('liberarMesa', {
    ruta: 'liberar-mesa',
    nombre: 'mesa.liberar',
    arma: (n: number) => {
      const no = `${nombreDeMesa(n)} no se liberó`
      return { sobre: String(n), cuerpo: { mesaId: laDe(n, no).id }, si: `${nombreDeMesa(n)} quedó libre`, no }
    },
    luego,
  })
  const cancelarReserva = comando('cancelarReserva', {
    ruta: 'cancelar-reserva',
    nombre: 'mesa.cancelar_reserva',
    arma: (n: number) => {
      const no = `La reserva de ${nombreDeMesa(n)} no se canceló`
      return { sobre: String(n), cuerpo: reservaDe(n, no), si: `La reserva de ${nombreDeMesa(n)} se canceló`, no }
    },
    luego,
  })
  const limpiarMesa = comando('limpiarMesa', {
    ruta: 'liberar-mesa',
    nombre: 'mesa.liberar',
    arma: (n: number) => {
      const no = `${nombreDeMesa(n)} sigue por limpiar`
      return { sobre: String(n), cuerpo: { mesaId: laDe(n, no).id }, si: `${nombreDeMesa(n)} quedó limpia`, no }
    },
    luego,
  })
  const estaApartada = (n: number) => estado.mesas.find((m) => m.n === n)?.reserva !== undefined && !mesaDelMotor(n)?.cuenta

  // ─── Con gente ───
  const moverCuenta = comando('moverCuenta', {
    ruta: 'cambiar-mesa',
    nombre: 'mesa.cambiar',
    arma: (de: number, a: number) => {
      const no = `${nombreDeMesa(de)} no se cambió de lugar`
      const destino = laDe(a, no)
      // A una por limpiar sólo se va de regreso: es la que acaban de dejar, y la que probaron queda libre.
      return { sobre: String(de), cuerpo: { cuentaId: cuentaDe(de, no), mesaId: destino.id, ...(destino.estado === 'limpieza' && { deshacer: true }) }, si: `${nombreDeMesa(de)} se cambió a ${nombreDeMesa(a)}`, no }
    },
    luego,
  })
  const pasarMesa = comando('pasarMesa', {
    ruta: 'pasar-mesa',
    nombre: 'mesa.pasar',
    arma: (n: number, mesero: number) => {
      const no = `${nombreDeMesa(n)} no cambió de mesero`
      const meseroId = empleoDe(mesero)
      if (!meseroId) throw new NoSePudo(no, SIN_EQUIPO, 'SIN_EQUIPO')
      return { sobre: String(n), cuerpo: { cuentaId: cuentaDe(n, no), meseroId }, si: `${nombreDeMesa(n)} cambió de mesero`, no }
    },
    luego,
  })
  const pedirCuenta = comando('pedirCuenta', {
    ruta: 'pedir-cuenta',
    nombre: 'cuenta.pedir',
    /** `pedida: false` es que ya no la quieren. */
    arma: (n: number, pedida = true) => {
      const no = pedida ? `La cuenta de ${nombreDeMesa(n)} no se pidió` : `${nombreDeMesa(n)} sigue pidiendo la cuenta`
      return { sobre: String(n), cuerpo: { cuentaId: cuentaDe(n, no), pedida }, si: pedida ? `${nombreDeMesa(n)} pidió la cuenta` : `${nombreDeMesa(n)} ya no pide la cuenta`, no }
    },
    luego,
  })
  const llevarCuenta = comando('llevarCuenta', {
    ruta: 'llevar-cuenta',
    nombre: 'cuenta.llevar',
    arma: (n: number) => {
      const no = `La cuenta de ${nombreDeMesa(n)} no se marcó`
      return { sobre: String(n), cuerpo: { cuentaId: cuentaDe(n, no) }, si: `La cuenta llegó a ${nombreDeMesa(n)}`, no }
    },
    luego,
  })
  const atender = comando('atender', {
    ruta: 'atender-mesa',
    nombre: 'mesa.atender',
    /** `hasta`: lo que se vio. Si después volvieron a llamar, sigue llamando. */
    arma: (n: number) => {
      const no = `${nombreDeMesa(n)} sigue llamando`
      const { id, llamada } = laDe(n, no)
      if (!llamada) throw YA_NO(n, no)
      return { sobre: String(n), cuerpo: { mesaId: id, hasta: llamada.hasta }, si: `${nombreDeMesa(n)} quedó atendida`, no }
    },
    luego,
  })

  // ─── Unir y separar ───
  const unir = comando('unirMesas', {
    ruta: 'unir-mesas',
    nombre: 'mesa.unir',
    /** La primera es la que lleva la cuenta. `juntarCuentas`: las dos pidieron y alguien dijo que sí; sin decirlo, el servidor no las junta. */
    arma: (principal: number, nuevas: readonly number[], juntarCuentas: boolean) => {
      const no = `${nombreDeMesa(principal)} no se unió`
      return { sobre: String(principal), cuerpo: { mesas: [principal, ...nuevas].map((n) => laDe(n, no).id), ...(juntarCuentas && { juntarCuentas }) }, si: `${nombreDeMesa(principal)} se unió`, no }
    },
    luego,
  })
  /** Las reglas se revisan aquí, para decirlo mientras se arrastra; el servidor las vuelve a revisar. */
  function unirMesas(una: number, otra: number, { juntarCuentas = false } = {}): Union | Promise<Union> {
    const union = unionDe(estado.mesas, una, otra, (n) => nombreDeMesa(n).replace(/^Mesa (?=\d+$)/, 'La mesa '))
    if (!union.ok) return union
    const suma = union.juntan.find((n) => (mesaDelMotor(n)?.consumoCentavos ?? 0) > 0)
    const confirma = (suma: number): Union => ({ ok: false, porque: 'Las dos ya tienen cuenta. Confirma si se juntan.', cuentas: { queda: union.principal, suma } })
    if (suma !== undefined && !juntarCuentas) return confirma(suma)
    const hecha = unir(union.principal, union.nuevas, juntarCuentas).then((): Union => union)
    // Lo invitado no suma y también cuenta: ésa la conoce el servidor, y entonces se pregunta.
    const callada = juntarCuentas ? undefined : union.juntan.find((n) => mesaDelMotor(n)?.cuenta)
    if (callada === undefined) return hecha
    return hecha.catch((e: unknown) => {
      if (e instanceof NoSePudo && e.regla === 'UNION_DE_MESAS_INVALIDA') return confirma(callada)
      throw e
    })
  }
  const separarMesas = comando('separarMesas', {
    ruta: 'separar-mesas',
    nombre: 'mesa.separar',
    arma: (n: number) => {
      const no = `${nombreDeMesa(n)} sigue unida`
      return { sobre: String(n), cuerpo: { mesaId: laDe(n, no).id }, si: `${nombreDeMesa(n)} se separó`, no }
    },
    luego,
  })

  // ─── Reservar y sacar de servicio ───
  const reservarMesa = comando('reservarMesa', {
    ruta: 'reservar-mesa',
    nombre: 'mesa.reservar',
    /** `fueraDeHorario`: a esa hora está cerrado y alguien dijo que sí; sin decirlo, el servidor no la aparta. */
    arma: (n: number, { hora, nombre, personas }: NonNullable<Mesa['reserva']>, fueraDeHorario?: boolean) => {
      const no = `${nombreDeMesa(n)} no se reservó`
      return { sobre: String(n), cuerpo: { mesaId: laDe(n, no).id, hora, nombre, personas, ...(fueraDeHorario ? { fueraDeHorario } : {}) }, si: `${nombreDeMesa(n)} quedó reservada`, no }
    },
    luego,
  })
  const moverReserva = comando('moverReserva', {
    ruta: 'mover-reserva',
    nombre: 'mesa.mover_reserva',
    arma: (de: number, a: number) => {
      const no = `La reserva sigue en ${nombreDeMesa(de)}`
      return { sobre: String(de), cuerpo: { ...reservaDe(de, no), haciaId: laDe(a, no).id }, si: `La reserva pasó a ${nombreDeMesa(a)}`, no }
    },
    luego,
  })
  const ponerFuera = comando('ponerFuera', {
    ruta: 'mesa-fuera',
    nombre: 'mesa.sacar_de_servicio',
    arma: (n: number, motivo: string) => {
      const no = `${nombreDeMesa(n)} sigue en servicio`
      return { sobre: String(n), cuerpo: { mesaId: laDe(n, no).id, motivo }, si: `${nombreDeMesa(n)} quedó fuera de servicio`, no }
    },
    luego,
  })
  const quitarFuera = comando('quitarFuera', {
    ruta: 'mesa-en-servicio',
    nombre: 'mesa.regresar_a_servicio',
    arma: (n: number) => {
      const no = `${nombreDeMesa(n)} sigue fuera de servicio`
      return { sobre: String(n), cuerpo: { mesaId: laDe(n, no).id }, si: `${nombreDeMesa(n)} volvió a servicio`, no }
    },
    luego,
  })

  // ─── La lista de espera ───
  // A nombre de quién están no va en `sobre`, ni en `si`, ni en `no`.
  const anotarEspera = comando('anotarEspera', {
    ruta: 'anotar-en-espera',
    nombre: 'espera.anotar',
    arma: (nombre: string, personas: number) => ({ sobre: 'lista', cuerpo: { nombre, personas }, si: 'El grupo quedó en la lista de espera', no: 'El grupo no se anotó' }),
    luego: () => traerEspera(),
  })
  const quitarEspera = comando('quitarEspera', {
    ruta: 'quitar-de-espera',
    nombre: 'espera.quitar',
    arma: (id: string) => ({ sobre: id, cuerpo: { id }, si: 'El grupo salió de la lista de espera', no: 'El grupo sigue en la lista de espera' }),
    luego: () => traerEspera(),
  })
  const regresarEspera = comando('regresarEspera', {
    ruta: 'quitar-de-espera',
    nombre: 'espera.quitar',
    arma: ({ id }: EnEspera) => ({ sobre: id, cuerpo: { id, regresar: true }, si: 'El grupo volvió a la lista de espera', no: 'El grupo no volvió a la lista de espera' }),
    luego: () => traerEspera(),
  })
  const sentarEspera = comando('sentarEspera', {
    ruta: 'sentar-de-espera',
    nombre: 'espera.sentar',
    /** A nombre de quién queda lo decide el servidor, como al abrir una sin decirlo. */
    arma: (id: string, n: number) => {
      const no = `${nombreDeMesa(n)} no se abrió`
      return { sobre: id, cuerpo: { id, mesaId: laDe(n, no).id }, si: `${nombreDeMesa(n)} se abrió`, no }
    },
    luego: () => Promise.all([traerMesas(), traerEspera()]),
  })

  /** Deshace haberlos sentado, de un solo paso: suelta su mesa y vuelven a su lugar, o no pasa nada de las dos cosas. */
  const regresarALaEspera = comando('regresarALaEspera', {
    ruta: 'regresar-a-la-espera',
    nombre: 'espera.regresar',
    arma: (_antes: Mesa, { id }: EnEspera) => ({ sobre: id, cuerpo: { id }, si: 'El grupo volvió a la lista de espera', no: 'El grupo no volvió a la lista de espera' }),
    luego: () => Promise.all([traerMesas(), traerEspera()]),
  })

  // ─── Deshacer ───
  // Con el motor no se regresa a una foto de antes, que borraría lo que hizo otro: se hace lo contrario, y el servidor dice si
  // todavía se puede. Lo que no tiene contrario (liberar una mesa, juntar dos cuentas) la pantalla no lo ofrece.
  function restaurarMesa(antes: Mesa, si: 'sentada' | 'cuenta' | 'fuera' | 'libre' | 'reservada'): Promise<void> {
    if (si === 'cuenta') return pedirCuenta(antes.n, false)
    if (si === 'fuera') return quitarFuera(antes.n)
    if (si === 'sentada' && !antes.reserva && !conGente(antes)) return liberar(antes.n)
    throw new Todavia('restaurarMesa', 'Esto no se puede deshacer')
  }

  // ─── El mapa ───
  const guardarMapa = comando('ponerMapa', {
    ruta: 'guardar-mapa',
    nombre: 'mapa.guardar',
    arma: (cambios: CambiosDelMapa) => ({ sobre: 'mapa', cuerpo: cambios, si: 'El mapa se guardó', no: 'El mapa no se guardó' }),
    luego: traerMapa,
  })
  empezarAGuardar(guardarMapa)

  return {
    abrirMesa,
    /** A una apartada se le quita la reserva; a la que se abrió por error, la cuenta. */
    liberarMesa: (n: number) => (estaApartada(n) ? cancelarReserva(n) : liberar(n)),
    limpiarMesa,
    moverCuenta,
    pasarMesa,
    pedirCuenta: (n: number) => pedirCuenta(n),
    llevarCuenta,
    atender,
    unirMesas: unirMesas as Puerto['unirMesas'],
    separarMesas,
    deshacerUnion: (_antes: unknown, principal: number, _nueva: number) => separarMesas(principal),
    reservarMesa,
    moverReserva,
    ponerFuera,
    quitarFuera,
    restaurarMesa,
    /** Ya estaba apartada a esa hora: si es fuera del horario, no se vuelve a preguntar. Si no lo es, no se dice que lo sea. */
    restaurarReserva: (antes: Mesa) => reservarMesa(antes.n, antes.reserva!, !horaDentro(abreHoy(), deHora(antes.reserva!.hora))),
    anotarEspera,
    quitarEspera,
    regresarEspera,
    regresarALaEspera,
    sentarEspera,
    /** El editor lo pone y sigue; guardarlo y lo que falle es de datos/guardar-mapa.ts. */
    ponerMapa: (antes: Mapa, mapa: Mapa) => cambiarMapa(antes, mapa),
    // Lo que se reservó en línea va en su propia entrega. `llamar` es de la demostración: aquí llaman desde la mesa. `servirMesa` va
    // con la cocina.
    ...porConectar('llamar', 'servirMesa'),
  }
}
