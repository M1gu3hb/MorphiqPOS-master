import type { Categoria, GrupoId, Marca, Opciones } from '~/data/menu'
import type { Alergeno } from '~/data/menus/tipos'
import type { Fase } from '~/site/idavuelta'

import type { Hex } from '../colores'
import type { Guardado } from '../estilos'

// LO QUE HAY DETRÁS DEL PORTAL. La página lee una `Foto` y manda `Gesto`s; nada más. Hoy contesta el aparato (una
// demostración entre pestañas) y después el servidor, con la misma forma. Todo el dinero va en centavos enteros.

// ─── La carta ───────────────────────────────────────────────────────────────

export type Grupo = { id: GrupoId; nombre: string; /** `una`: se elige exactamente una. */ modo: 'una' | 'varias'; minimo?: number; maximo?: number; opciones: readonly { id: string; nombre: string; precio?: number }[]; defecto?: string; /** Máximo una, y puede no ser ninguna. */ opcional?: true; /** Cómo se dice lo elegido, si el id del grupo no lo dice: «sin cebolla», «con queso». */ seLee?: 'sin' | 'extras' | 'picante' }
/** La foto de un platillo: dos tamaños y su mancha, la misma foto muy desenfocada, que se ve mientras llega. */
export type FotoPlatillo = { chica: string; grande: string; dia: string; noche: string; credito?: { autor: string; licencia: string; fuente: string } }
export type Platillo = { id: string; nombre: string; categoria: Categoria; precio: number; nota: string; marcas?: readonly Marca[]; /** Lo que puede hacer daño: se dice en su ficha. */ alergenos?: readonly Alergeno[]; grupos?: readonly Grupo[]; /** Se cobra por lo que pesa: `precio` es el del kilo (o litro). Se ve, pero lo pide el mesero. */ peso?: 'g' | 'ml'; agotado?: boolean; foto?: FotoPlatillo }

// ─── La mesa ────────────────────────────────────────────────────────────────

export type Persona = { id: string; nombre: string; inicial: string; /** Su color. */ cat: Categoria; /** -1: ya no quedaban sillas. */ silla: number }
/** `alergia` sólo viaja a la cocina: a los demás teléfonos no se les enseña. */
export type PersonaGuardada = Persona & { /** Cuándo tocó su teléfono por última vez: en una mesa sin abrir, de eso depende que siga ahí. */ toco: number; alergia?: string; nota?: number; comentario?: string }
export type Linea = { id: string; de: string; platillo: string; cantidad: number; opciones: Opciones; nota?: string; /** Una pieza con sus extras. */ precio: number; /** Con qué pedido salió. Sin ella, se está juntando. */ ronda?: string }
export type LineaGuardada = Linea & { alergia?: string }
/** Lo que hizo la gente y tiene que llegarle a alguien. `llego`: el punto de venta ya lo tiene. Sin eso, no se dice que alguien sabe. */
type Avisado = { pidio: number; llego?: true }
/** Un pedido: lo que la mesa mandó junto. `enviando`: el mesero todavía no lo confirma. */
export type Ronda = Avisado & {
  id: string
  fase: Exclude<Fase, 'fallo'>
  /** Los renglones que la cocina ya terminó. */
  hechas: readonly string[]
  /** Se pidió con la mesa sin abrir: lo confirma el mesero, aunque los demás salgan solos. */
  sinAbrir?: true
}
export type Propina = { modo: 'pct' | 'monto'; valor: number }
/** Lo que el mesero anotó aparte: va en la cuenta, sin decir de quién. */
export type DelMesero = { nombre: string; cantidad: number; importe: number }
/** Lo que pasó del otro lado y hay que contarle a la mesa. Uno a la vez: el más nuevo. */
export type Dice = {
  /** El mesero lo quitó todo · lo corrigió · nadie lo confirmó a tiempo · cambiaron de mesa · juntaron dos mesas · se acabó algo que iba en camino · cambió lo que cuesta · pidieron cuando ya se cobraba, y no entró. */
  que: 'vacio' | 'cambio' | 'sin-confirmar' | 'mudada' | 'juntas' | 'acabo' | 'precio' | 'cobrada'
  platillos?: readonly string[]
  cuando: number
}

/** UNA CUENTA: lo que comparten todos los teléfonos de una mesa. El teléfono se amarra a ella, no al número de la mesa. */
export type Estado = {
  v: 1
  /** Dónde está ahora. Puede cambiar: la mudan, juntan dos mesas o le cambian el número. */
  mesa: { n: number; /** «Mesa 5», o como le digan. */ nombre: string; sillas: number; mesero: string }
  /** Cuál cuenta es. Cada vez que la mesa se abre es otra: quien estaba antes no es de ésta. */
  visita: string
  /** `cerrada`: se acabó sin pagarse (se fueron, o la mesa se liberó). */
  estado: 'sin-abrir' | 'abierta' | 'pagada' | 'cerrada'
  /** Se juntó con otra: ésa es la que sigue. */
  sigue?: string
  personas: readonly PersonaGuardada[]
  lineas: readonly LineaGuardada[]
  rondas: readonly Ronda[]
  llama: Avisado | null
  cuenta: (Avisado & { propina: Propina | null }) | null
  delMesero: readonly DelMesero[]
  rebaja: number
  /** El IVA que se suma a la carta, en puntos base. 0: no hay, o ya va en los precios. */
  ivaAparte: number
  /** Lo que ya se pagó de una cuenta que se cobra en partes. */
  pagado: number
  /** Lo que falta de la propina con que se está cobrando. `null`: nadie ha pagado, y la propina es la que elija la mesa. */
  dejan: number | null
  dice?: Dice
  /** Las claves de los últimos gestos: el mismo dos veces cuenta una. */
  intentos: readonly string[]
  toco: number
}

// ─── Lo que manda el teléfono ───────────────────────────────────────────────

export type Pide =
  | { que: 'sumar'; platillo: string; cantidad: number; opciones: Opciones; nota?: string }
  /** Una pieza de ese renglón. */
  | { que: 'quitar'; linea: string }
  /** Sigo aquí: sólo tocó la pantalla. */
  | { que: 'aqui' }
  | { que: 'nombre'; nombre: string }
  | { que: 'alergia'; texto: string }
  | { que: 'pedir' }
  | { que: 'llamar'; si: boolean }
  | { que: 'cuenta'; propina: Propina | null }
  | { que: 'calificar'; nota: number; comentario: string }
/** `intento`: la clave con que un gesto repetido se reconoce. Quién lo hizo no viaja: lo pone la puerta. */
export type Gesto = Pide & { intento: string }

/** Por qué no se pudo. */
export type No = 'datos' | 'no-existe' | 'agotado' | 'cambio' | 'lleno' | 'mesa-llena' | 'no-es-tuyo' | 'ya-salio' | 'vacio' | 'pagada' | 'no-se-puede' | 'sin-red' | 'fallo'
  /** Sólo con servidor: algo subió de precio y no salió nada · piden la cuenta y falta que el mesero mande algo · esa clave era de otra cosa. */
  | 'subio' | 'sin-confirmar' | 'clave-usada'

/** Lo que dice el punto de venta. */
export type Aviso =
  | { que: 'mesa'; estado: Estado['estado']; n?: number; nombre?: string; sillas?: number; mesero?: string }
  /** Ya tiene esto: esos pedidos, la llamada, la cuenta. */
  | { que: 'llego'; rondas: readonly string[]; llama: boolean; cuenta: boolean }
  | { que: 'parada'; ronda: string; fase: Ronda['fase']; hechas: readonly string[] }
  /** Lo que quedó de un pedido después de que el mesero lo revisó. Lo que ya no viene, se quitó; `acabo`: porque ya no hay. */
  | { que: 'quedan'; ronda: string; lineas: Readonly<Record<string, Queda>>; acabo?: readonly string[] }
  | { que: 'atendida' }
  | { que: 'cuenta'; delMesero: readonly DelMesero[]; rebaja: number; ivaAparte: number; pagado: number; dejan: number | null }
/** Un renglón como está en la comanda. */
export type Queda = { cantidad: number; opciones: Opciones; precio: number; nota?: string }

// ─── Lo que ve la página ────────────────────────────────────────────────────

/** Qué se puede hacer. Cómo se ve es otra cosa (`../estilos.ts`). */
export type Ajustes = {
  encendido: boolean
  /** Con el teléfono se pide, o sólo se ve la carta. */
  pide: boolean
  llamar: boolean
  cuenta: boolean
  propina: boolean
  porcentajes: readonly number[]
  /** Quién suelta el pedido a la cocina. */
  confirma: 'mesero' | 'mesa'
}
export const DE_FABRICA: Ajustes = { encendido: true, pide: true, llamar: true, cuenta: true, propina: true, porcentajes: [10, 15, 20], confirma: 'mesero' }

export type LineaVista = Linea & { cat: Categoria; nombre: string; resumen: string; lista: boolean; /** Ya no hay: no sale con lo demás. */ acabo?: boolean; /** Sí hay, pero la carta cambió y hay que elegirlo otra vez: tampoco sale. */ cambio?: boolean; /** Lo que costaba cuando la sumaron, si cambió. */ antes?: number; /** Se pidió con la cuenta ya pedida: no está en ella hasta que el mesero lo acepte. */ aparte?: true }
export type Foto = {
  /** `cerrada`: la cuenta de este teléfono ya no sigue. Para sentarse otra vez hay que leer el código. `llena`: ya no cabe otro teléfono. */
  parada: 'apagado' | 'codigo-viejo' | 'pagada' | 'cerrada' | 'llena' | null
  /** La mesa ya pagó y a este teléfono le toca decir cómo estuvo. */
  toca: 'calificar' | 'gracias' | null
  trayendo: boolean
  sinRed: boolean
  /** Este teléfono pidió algo que todavía no sale de aquí. */
  porSalir: boolean
  negocio: { nombre: string; lugar: string; /** Su logo, sobre claro y sobre oscuro. */ logo?: { claro: string; oscuro: string } }
  guardado: Guardado
  /** El color que el negocio le puso a una sección, encima del de siempre. */
  colores: Partial<Record<Categoria, Hex>>
  puede: Ajustes
  carta: readonly Platillo[]
  mesa: { nombre: string; sillas: number; mesero: string; abierta: boolean }
  yo: string | null
  gente: readonly Persona[]
  miAlergia: string
  /** Pedí algo antes de escribir mi alergia y ya salió sin ella. */
  sinAlergia: boolean
  lineas: readonly LineaVista[]
  rondas: readonly Ronda[]
  /** La parada del último pedido que sigue en camino (o la del último, si ya salieron todos). */
  fase: Ronda['fase'] | null
  /** El punto de venta ya tiene ese pedido. */
  recibido: boolean
  llama: boolean
  cuenta: { propina: Propina | null } | null
  /** Lo que el punto de venta ya tiene de lo que se pidió. */
  visto: { llama: boolean; cuenta: boolean }
  /** Algo salió de aquí hace rato y nadie lo ha recibido: hay que hacer una seña. */
  tarda: boolean
  delMesero: readonly DelMesero[]
  rebaja: number
  /** El IVA que se suma a la carta, en puntos base. 0: no hay, o ya va en los precios. */
  ivaAparte: number
  pagado: number
  dejan: number | null
  dice: Dice | null
}

/** LA PUERTA: lo único que la página conoce de los datos. */
export type Puerta = {
  foto: () => Foto
  alCambiar: (f: () => void) => () => void
  /** `null`: quedó. */
  hacer: (g: Pide & { intento?: string }) => Promise<No | null>
  /** Cuando ya hay qué enseñar. Sin esto, desde el principio. */
  espera?: Promise<void>
}
