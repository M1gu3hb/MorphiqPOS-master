import type { Categoria } from '~/data/menu'
import type { Rol } from '~/data/personal'

// LA TARJETA DE CLIENTE FRECUENTE: los datos. El dinero va en centavos y los puntos y las visitas son enteros. El saldo no se
// guarda en ningún lado: se suma de los movimientos (libro.ts). Son los mismos nombres de la firma del servidor (firmas/FI.ts).

export type Centavos = number
export type Junta = 'visitas' | 'puntos'

export type Premio = Readonly<{
  id: string
  nombre: string
  /** Con cuántas visitas se gana, o cuántos puntos cuesta. */
  en: number
  /** Lo que le cuesta al negocio darlo. No sale a la página del cliente. */
  costo: Centavos
}>

export type Programa = Readonly<{
  encendido: boolean
  como: Junta
  /** El último premio siempre va en la última visita: es el que llena la tarjeta. */
  visitas: Readonly<{ cuantas: number; /** Lo menos que se consume para que cuente. */ minimo: Centavos; premios: readonly Premio[] }>
  puntos: Readonly<{ porCada: Centavos; da: number; premios: readonly Premio[] }>
  /** Lo que no cuenta. La propina nunca cuenta. */
  fuera: readonly Categoria[]
  conDescuento: boolean
  paraLlevar: boolean
  /** Meses sin venir para que se borre lo juntado. Nulo: nunca. */
  caduca: number | null
  /** Cuándo se cambió la caducidad: a nadie se le vence antes de 30 días de eso. */
  caducaDesde: number | null
  canjea: 'piso' | 'caja' | 'gerencia'
  /** Lo ofrece Cobrar, ya cobrado. */
  enCobrar: boolean
  topes: Readonly<{ /** Cuentas por tarjeta. */ porDia: number }>
  /** Días que se guardan el nombre y el teléfono desde la última visita. */
  guardaDias: number
}>

/** `dia`, `folio`, `consumo`: como quedó pagada. `rebaja`: lo que se le descontó. `por`: antes de esa rebaja. */
export type Cuenta = Readonly<{
  folio: string
  /** «Mesa 5», «Para llevar 12». */
  mesa: string
  cuando: number
  /** Sin propina y ya con sus descuentos. */
  consumo: Centavos
  rebaja: Centavos
  llevar: boolean
  por: Readonly<Partial<Record<Categoria, Centavos>>>
  /** Va en el QR del ticket. Al azar y de un solo uso. */
  pase: string
  /** Lo que se le ha devuelto. */
  devuelto?: Centavos
  /** Se canceló y se cobró otra vez: lo que sumó antes de este movimiento ya no es de ella. */
  desde?: number
}>

export type Tarjeta = Readonly<{
  id: string
  /** Lo que dice su código. Al azar: no se adivina ni va en orden. Vacía: la borraron. */
  llave: string
  /** Con esto su teléfono hace el código que cambia. */
  secreto: string
  nombre: string
  telefono: string
  alta: number
  /** Es de alguien del equipo: no se la puede sumar a sí mismo. */
  empleado?: string
  /** El último código que se leyó: ése y los de antes ya no sirven. */
  paso?: number
  borrada?: number
}>

/**
 * `visita` y `puntos` van con una cuenta · `mano` con un motivo · `gana` un premio · `llena` la tarjeta y empieza otra · `canje` ·
 * `regresa` por una cuenta cancelada o devuelta · `deshace` alguien se equivocó · `caduca`.
 */
export type Que = 'visita' | 'puntos' | 'mano' | 'gana' | 'llena' | 'canje' | 'regresa' | 'deshace' | 'caduca'
/** Cómo se supo de quién era: el código que cambia, el fijo de la cartera de Apple, su teléfono o el ticket. */
export type Como = 'codigo' | 'fijo' | 'telefono' | 'ticket'
export type Regla = Readonly<{ minimo: Centavos } | { porCada: Centavos; da: number }>
export type Movimiento = Readonly<{
  id: string
  tarjeta: string
  cuando: number
  que: Que
  /** Si juntaba visitas o puntos: no se mezclan. */
  de: Junta
  /** Lo que mueve el saldo, con su signo. */
  cuanto: number
  /** El empleado, o `cliente` si fue con su ticket, o `sistema`. */
  quien: string
  /** Los que salieron juntos llevan el del primero. */
  grupo: string
  /** El que corrige o canjea. */
  sobre?: string
  cuenta?: string
  /** De esa cuenta, lo que contó. */
  consumo?: Centavos
  regla?: Regla
  premio?: Premio
  motivo?: string
  autorizo?: string
  como?: Como
}>

/** Un código leído: tres minutos con esa tarjeta en la mano, para esa persona. Sirve para un canje: con él se gasta. */
export type Lectura = Readonly<{ id: string; tarjeta: string; quien: string; hasta: number; fijo: boolean; paso?: number; gastada?: true }>
/** Lo que decía la pantalla al tocar «Canjear»: su saldo y lo que pedía el premio. */
export type LoQueVio = Readonly<{ saldo: number; en: number }>

export type Estado = Readonly<{
  programa: Programa
  tarjetas: readonly Tarjeta[]
  movimientos: readonly Movimiento[]
  cuentas: readonly Cuenta[]
  lecturas: readonly Lectura[]
  /** Lo que se contestó a cada intento: repetido, contesta lo mismo y no hace nada. */
  hechos: readonly Readonly<{ clave: string; r: Hecho }>[]
}>

export type Quien = Readonly<{ id: string; rol: Rol }>
export type Contexto = Readonly<{ ahora: number; quien: Quien; /** Quien puso su PIN. */ autoriza?: Quien | null; /** No hay nadie más de gerencia: lo suyo lo autoriza ella misma, con su PIN. */ unica?: boolean; id: () => string }>

export type PorqueNo =
  | 'apagado' | 'datos' | 'sin-permiso' | 'pide-permiso' | 'sin-tarjeta' | 'sin-cuenta' | 'cuenta-usada' | 'cuenta-vieja' | 'no-llega' | 'tope-dia' | 'es-tuya'
  | 'sin-premio' | 'ya-canjeado' | 'no-alcanza' | 'cambio' | 'otro-precio' | 'falta-motivo' | 'tope-mano' | 'ya-deshecho' | 'premio-usado' | 'ticket'
  | 'no-cuenta' | 'sin-telefono' | 'del-equipo' | 'en-una-cuenta' | 'ya-esta' | 'codigo' | 'codigo-viejo' | 'codigo-leido' | 'espera' | 'sin-comprobar' | 'sin-red' | 'fallo'
export type No = Readonly<{ ok: false; porque: PorqueNo; /** Lo que hace falta saber: cuánto falta, quién ya lo hizo. */ dato?: string | number; /** Lo dijo el servidor, con sus palabras. */ frase?: string; /** Se perdió la respuesta: puede que sí haya pasado. */ nose?: true }>
export type Hecho = Readonly<{ ok: true; movimiento: string; cuanto: number; saldo: number; gano: readonly Premio[] }>
export type R<T = Hecho> = T | No
