import type { ErrorComando, Resultado } from '@morphiqpos/contracts'

import { creaAguante, PRONTO, TOPE } from '~/data/aguante'

import { hayRed, ponerContesta, SIN_RESPUESTA as SE_RINDE } from '../idavuelta'
import { fallaEnsayada } from './ensayo'
import { delEspejo, recordar, vaUnCambio } from './espejo'

// Cómo se le pide algo al motor: siempre POST a /api/motor/<acción>, con JSON y del mismo sitio. La cookie de la sesión
// viaja sola y la pantalla nunca la ve. El negocio y la sucursal no se mandan: los sabe el servidor.

export type Accion = 'pulso' | 'entrar' | 'salir' | 'sesion' | 'intento' | 'mesas' | 'caja' | 'abrir-caja' | 'negocio' | 'guardar-negocio' | 'subir-imagen' | DeMesas | DeOrden | DeCocina | DeCobro | DeCaja | DeVentas | DeCarta | DeAlmacen | DePersonas | DelPortal | 'registros' | 'exportar-registros' | DeAvisos | DeDatos | DeAparatos | DeClientes | DeReservas | DeFrecuentes | DeLaDemostracion
/** Lo que piden desde sus teléfonos, cómo es el portal y los códigos de las mesas (datos/pedido-del-motor.ts, puesto-del-motor.ts y codigos-del-motor.ts). */
type DelPortal =
  | 'mandar-lo-que-pidieron' | 'portal-del-negocio' | 'fijar-portal' | 'codigos' | 'fijar-diseno-de-codigos' | 'cambiar-codigo' | 'regresar-codigo' | 'codigos-impresos' | 'codigos-no-salieron'
/** Mesas y su mapa (datos/comandos/mesas.ts). */
type DeMesas =
  | 'equipo' | 'mapa' | 'guardar-mapa' | 'abrir-mesa' | 'liberar-mesa' | 'unir-mesas' | 'separar-mesas' | 'cambiar-mesa' | 'pasar-mesa'
  | 'reservar-mesa' | 'mover-reserva' | 'cancelar-reserva' | 'mesa-fuera' | 'mesa-en-servicio' | 'pedir-cuenta' | 'llevar-cuenta' | 'atender-mesa'
  | 'cerrar-seccion' | 'marcar-mapa-de-siempre' | 'volver-al-mapa-de-siempre' | 'lista-de-espera' | 'anotar-en-espera' | 'sentar-de-espera' | 'quitar-de-espera' | 'regresar-a-la-espera'
/** La orden y los pedidos para llevar (datos/comandos/orden.ts, llevar.ts y regresar.ts), y el nombre de una cuenta (datos/nombre-de-cuenta.ts). */
type DeOrden =
  | 'carta' | 'cuenta' | 'guardar-renglones' | 'enviar-cocina' | 'cancelar-renglon' | 'descuento' | 'cortesia' | 'regresar-renglon' | 'regresar-descuento'
  | 'para-llevar' | 'abrir-para-llevar' | 'cambiar-para-llevar' | 'descartar-para-llevar' | 'entregar-para-llevar' | 'nombrar-cuenta'
/** Cobrar y sus ajustes (datos/comandos/cobro.ts, cobrar-vivo.ts y ventas-vivas.ts). */
type DeCobro = 'cobrar' | 'dividir-cuenta' | 'cancelar-cobro' | 'devolver-pago' | 'tarjeta-en-terminal' | 'tarjeta-no-paso' | 'ajustes-de-venta' | 'fijar-ajustes-de-venta'
/** Cocina y sus estaciones (datos/cocina-viva.ts y cocina-ajustes.ts). */
type DeCocina = 'cocina' | 'mover-platillos' | 'regresar-platillos' | 'cancelacion-vista' | 'ajustes-de-cocina' | 'fijar-cocina'
/** El corte y las cajas del negocio (datos/comandos/caja.ts, datos/corte-vivo.ts y datos/cajas-ajustes.ts). */
type DeCaja =
  | 'mover-caja' | 'cambiar-billetes' | 'deshacer-movimiento' | 'contar-caja' | 'cerrar-caja' | 'reabrir-caja' | 'traer-caja' | 'devolver-caja' | 'arreglar-terminal'
  | 'corte-completo' | 'propinas' | 'entregar-propinas' | 'dar-propina' | 'dia'
  | 'cajas' | 'agregar-caja' | 'cambiar-caja' | 'ordenar-cajas' | 'quitar-caja' | 'fijar-fondo' | 'fijar-reglas-de-caja'
/** Las ventas y el reporte (datos/tickets-vivos.ts, datos/ventas-del-motor.ts y datos/reporte-vivo.ts). */
type DeVentas = 'ventas' | 'venta' | 'abrir-venta' | 'devolver-venta' | 'corregir-pago' | 'terminal-regresada' | 'deshacer-operacion' | 'reporte'
/** A quién se avisa y con qué suena (datos/avisos-vivos.ts). */
type DeAvisos = 'ajustes-de-avisos' | 'fijar-avisos'
/** La carta que se edita (datos/carta-editada.ts). */
type DeCarta =
  | 'carta-para-editar' | 'ficha-de-platillo' | 'crear-platillo' | 'guardar-platillo' | 'archivar-platillo' | 'volver-platillo'
  | 'ordenar-carta' | 'cambiar-precios' | 'guardar-grupo' | 'quitar-grupo' | 'volver-grupo' | 'agotar' | 'deshacer-operacion'
  | 'guardar-seccion' | 'ordenar-secciones' | 'quitar-seccion' | 'volver-seccion' | 'fijar-fotos-de-la-carta'
/** El almacén, lo que se compra y se debe, y las recetas (datos/almacen-vivo.ts y almacen-editado.ts). */
type DeAlmacen =
  | 'inventario' | 'movimientos-de-insumo' | 'guardar-insumo' | 'archivar-insumo' | 'poner-costo' | 'por-atender' | 'motivos-de-merma' | 'registrar-merma' | 'registrar-consumo' | 'registrar-entrada' | 'anotar-conteo'
  | 'compras-y-gastos' | 'registrar-compra' | 'registrar-gasto' | 'gastos-fijos' | 'guardar-gasto-fijo' | 'por-pagar' | 'pagar' | 'mover-vencimiento' | 'proveedores' | 'proveedor' | 'guardar-proveedor'
  | 'receta' | 'guardar-receta' | 'preparaciones' | 'guardar-preparacion' | 'registros'
/** El equipo del negocio (datos/personas-vivas.ts). */
type DePersonas =
  | 'personas' | 'anadir-persona' | 'nombrar-persona' | 'poner-puesto' | 'dar-pin' | 'ver-pin' | 'baja-de-persona' | 'regresar-persona' | 'deshacer-persona'
/** Los clientes (datos/clientes-vivos.ts). */
type DeClientes = 'clientes' | 'cliente' | 'anadir-cliente' | 'corregir-cliente' | 'unir-clientes' | 'borrar-cliente' | 'cliente-de-la-cuenta' | 'cliente-nuevo-en-la-cuenta'
/** La tarjeta de cliente frecuente (datos/frecuentes-vivos.ts y fidelidad/datos/viva.ts). */
type DeFrecuentes =
  | 'tarjeta-en-servicio' | 'programa-de-tarjeta' | 'guardar-programa-de-tarjeta' | 'cara-de-tarjeta' | 'guardar-cara-de-tarjeta' | 'como-va-la-tarjeta' | 'registro-de-tarjetas'
  | 'leer-tarjeta' | 'buscar-tarjeta' | 'hacer-tarjeta' | 'tarjeta' | 'enlace-de-tarjeta' | 'cambiar-enlace-de-tarjeta' | 'cuentas-por-sumar' | 'sumar-a-tarjeta' | 'sumar-a-mano' | 'canjear-premio' | 'premio-en-la-cuenta' | 'deshacer-de-tarjeta'
/** Los datos del negocio (datos/datos-vivos.ts). */
type DeDatos = 'datos' | 'sacar-datos' | 'traer-carta' | 'dejar-en-ceros'
/** Reservas en línea: cómo se reserva y su página (datos/reservas-del-motor.ts), y quién viene (datos/libro-del-motor.ts). */
type DeReservas =
  | 'reservas-ajustes' | 'reservas-guardar-ajustes' | 'reservas-publicar' | 'reservas-pausar' | 'poner-enlace-publico'
  | 'reservas-libro' | 'reservas-cuenta-dias' | 'reservas-aceptar' | 'reservas-rechazar' | 'reservas-cancelar' | 'reservas-levantar' | 'reservas-no-llego' | 'reservas-si-llego'
  | 'reservas-sentar' | 'reservas-poner-mesa' | 'reservas-bloquear' | 'reservas-desbloquear' | 'reservas-bloqueados'
/** Los aparatos de la sucursal (datos/aparatos-vivos.ts y datos/lo-mio.ts). */
type DeAparatos = 'aparatos' | 'fijar-aparato' | 'cerrar-sesion-de-aparato' | 'olvidar-aparato' | 'pide-prueba' | 'mi-aparato' | 'cuento-lo-mio'
/** El modo automático (datos/demostracion-viva.ts y otro-negocio.ts). El servidor contesta que no en cualquier negocio que no sea de demostración. */
type DeLaDemostracion = 'demostracion' | 'demostracion-vuelta' | 'demostracion-ritmo' | 'demostracion-por-reiniciar' | 'demostracion-reiniciar' | 'demostracion-cambiar'

/** No contestó nadie: no hay red, o tardó de más. */
export const SIN_RESPUESTA = 'SIN_RESPUESTA'
/** Se cayó por dentro, o contestó algo que no se entiende. */
export const SERVIDOR = 'SERVIDOR'

/** `codigo`: uno de los dos de arriba, o el del motor (packages/contracts → CODIGOS_COMANDO). */
export class FalloMotor extends Error {
  constructor(
    readonly codigo: string,
    mensaje = '',
    readonly mas: Readonly<{
      /** Sólo al pasarse de intentos con el PIN. */
      esperaSegundos?: number
      /** Cuál regla del negocio no se cumplió: `CAJA_YA_ABIERTA`. */
      regla?: string
      /** A esa hora el negocio está cerrado: se puede, si se confirma. */
      fueraDeHorario?: true
      /** Dijo que no, pero lo que ya cobró la terminal quedó escrito: sale por aclarar en el corte. */
      quedoAnotado?: true
      /** La tarjeta de cliente frecuente dice además cuánto: lo que falta, lo que tiene, lo que cuesta ahora (`regla` es el porqué). */
      dato?: number | string
      /** No llegó a salir de este aparato: seguro que no pasó. */
      noSalio?: true
      /** Sólo preguntaba, y se perdió después de esperarla: se puede repetir pronto. */
      otraPronto?: true
    }> = {},
  ) {
    super(mensaje)
    this.name = 'FalloMotor'
  }
  get esperaSegundos() {
    return this.mas.esperaSegundos
  }
  get regla() {
    return this.mas.regla
  }
  /** Se mandó: aunque nadie haya contestado, pudo haber pasado. */
  get salio() {
    return !this.mas.noSalio
  }
}

const oyen = new Map<Accion, (datos: unknown) => void>()
/** Lo que contesta una acción, para quien además de ponerse al día necesita algo de ahí: qué operación se podrá deshacer. */
export const alContestar = (accion: Accion, oir: (datos: unknown) => void) => void oyen.set(accion, oir)

/** Cuánto se le espera a cada pregunta, según cómo le ha ido. */
const aguantes = new Map<Accion, ReturnType<typeof creaAguante>>()
function aguanteDe(accion: Accion) {
  const suyo = aguantes.get(accion) ?? creaAguante()
  aguantes.set(accion, suyo)
  return suyo
}

/**
 * Pide algo. Devuelve los datos y la hora del servidor: los minutos de las mesas se cuentan con su reloj, no con el de aquí.
 * `sola`: la pantalla lo pide sin que nadie haya tocado nada; se contesta igual, pero no alarga la sesión de gerencia.
 * `clave`: la de intento, en todo lo que cambia algo. La pone datos/intentos.ts.
 * `seRepite`: es una pregunta chica que de todos modos se vuelve a hacer: si se pierde, se deja de esperar antes (data/aguante.ts).
 * `espera`: sube algo que pesa y todavía no cambia nada de lo que se ve: se le espera todo esto (ms), y lo del pulso sigue valiendo.
 */
export async function pedir<T>(accion: Accion, cuerpo: object = {}, { sola = false, clave, seRepite = false, espera }: { sola?: boolean; clave?: string; seRepite?: boolean; espera?: number } = {}): Promise<{ datos: T; hora: number }> {
  if (!hayRed()) throw new FalloMotor(SIN_RESPUESTA, '', { noSalio: true })
  // Lo que se pide solo y ya llegó junto en el pulso de esta vuelta (datos/pulso.ts) no se vuelve a pedir.
  const ya = sola && !clave ? delEspejo(accion, cuerpo) : undefined
  if (ya && 'no' in ya) throw falloDe(ya.no)
  if (ya) return { datos: ya.datos as T, hora: ya.hora }
  const termino = clave && espera === undefined ? vaUnCambio() : undefined
  const salio = performance.now()
  let contesto = true
  try {
    return await alServidor<T>(accion, cuerpo, { sola, clave, aguante: seRepite ? aguanteDe(accion) : undefined, espera })
  } catch (e) {
    contesto = e instanceof FalloMotor && ![SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)
    throw e
  } finally {
    termino?.()
    if (contesto && !clave) recordar(accion, cuerpo, salio)
  }
}

type Como = Readonly<{ sola: boolean; clave?: string; aguante?: ReturnType<typeof creaAguante>; espera?: number }>
async function alServidor<T>(accion: Accion, cuerpo: object, { sola, clave, aguante, espera }: Como): Promise<{ datos: T; hora: number }> {
  const ensayo = fallaEnsayada(accion, clave)
  if (ensayo) await new Promise((listo) => window.setTimeout(listo, SE_RINDE))
  if (ensayo === 'sinRespuesta') throw new FalloMotor(SIN_RESPUESTA)
  const corta = new AbortController()
  const reloj = window.setTimeout(() => corta.abort(), espera ?? aguante?.cuanto() ?? TOPE)
  const salio = performance.now()
  let r: Response
  let texto: string
  try {
    r = await fetch(`/api/motor/${accion}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1', ...(sola && { 'x-morphiqpos-automatica': '1' }), ...(clave && { 'idempotency-key': clave }) },
      body: JSON.stringify(cuerpo),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: corta.signal,
    })
    texto = await r.text()
    aguante?.llego(performance.now() - salio)
  } catch {
    const espero = performance.now() - salio
    aguante?.sePerdio(espero)
    throw new FalloMotor(SIN_RESPUESTA, '', !clave && espero >= PRONTO ? { otraPronto: true } : {})
  } finally {
    window.clearTimeout(reloj)
  }
  if (ensayo) throw new FalloMotor(SIN_RESPUESTA)
  const c = leer<T>(texto)
  // Contestó, aunque sea que no: hay con quién hablar.
  if (c && r.status < 500) ponerContesta(true)
  if (c?.ok && clave) oyen.get(accion)?.(c.datos)
  if (c?.ok) return { datos: c.datos, hora: Date.parse(r.headers.get('date') ?? '') || Date.now() }
  if (!c?.error || r.status >= 500) throw new FalloMotor(SERVIDOR)
  throw falloDe(c.error)
}

/** El «no» del servidor, como lo entiende la pantalla. */
function falloDe(error: ErrorComando): FalloMotor {
  if (error.codigo === 'ERROR_INTERNO') return new FalloMotor(SERVIDOR)
  const { esperaSegundos, regla: cual, motivo, fueraDeHorario, quedoAnotado, enLaCarta, porque, dato } = error.datos ?? {}
  // La tarjeta de cliente frecuente contesta su porqué y, si hace falta, cuánto.
  const deTarjeta = cual === 'FIDELIDAD'
  // Una nota o un gasto que ya está trae además por qué: «folio_repetido». Es lo que se pregunta. Y la sección que se quiere
  // quitar, cuántos platillos tiene: falta decir a cuál pasan.
  const regla = deTarjeta ? porque : (motivo ?? (typeof enLaCarta === 'number' ? 'FALTA_A_CUAL' : cual))
  return new FalloMotor(error.codigo, error.mensaje, { ...(typeof esperaSegundos === 'number' && { esperaSegundos }), ...(typeof regla === 'string' && { regla }), ...(fueraDeHorario === true && { fueraDeHorario }), ...(quedoAnotado === true && { quedoAnotado }), ...(deTarjeta && (typeof dato === 'number' || typeof dato === 'string') && { dato }) })
}

function leer<T>(texto: string): Resultado<T> | null {
  try {
    return JSON.parse(texto) as Resultado<T>
  } catch {
    return null
  }
}
