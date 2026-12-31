import type { Guardado } from '~/portal/estilos'

// LO QUE VIAJA ENTRE LA PÁGINA DE RESERVACIONES Y QUIEN LE CONTESTA. Hoy contesta este mismo aparato (la demostración); el
// servidor contestará con los mismos nombres. Dinero en centavos. La hora de adentro son MINUTOS del día en que abre el
// negocio: pasada la medianoche sigue contando (1470 son las 00:30 de esa noche), así nadie cae en el día equivocado.

/** «AAAA-MM-DD». */
export type Dia = string
export type Min = number
export type Centavos = number

// ─── Lo que el negocio eligió ───────────────────────────────────────────────

/** Las cuatro formas de trabajar ya armadas. No se guarda cuál: se reconoce por lo que quedó puesto (`formaDe`). */
export type FormaDeTrabajar = 'llegan' | 'confirmo' | 'anticipo' | 'eligen'
/** Cómo se escoge el lugar: la mesa en el mapa, sólo la zona, o la pone el restaurante. */
export type ComoSeElige = 'mapa' | 'zona' | 'asignan'
export type Monto = Readonly<{ por: 'reserva' | 'persona'; centavos: Centavos }>
/** Lo que se le pide a una reserva. `revisa`: antes contesta el restaurante. */
export type Trato = Readonly<{ revisa: boolean; cobro: 'nada' } | { revisa: boolean; cobro: 'anticipo' | 'garantia'; monto: Monto }>
export type Cuando =
  | Readonly<{ tipo: 'personas'; desde: number }>
  /** 0 es domingo. */
  | Readonly<{ tipo: 'dias'; dias: readonly number[] }>
  | Readonly<{ tipo: 'fecha'; dia: Dia }>
  | Readonly<{ tipo: 'hora'; desde: Min }>
export type Regla = Readonly<{ id: string; cuando: Cuando; trato: Trato }>
/** De qué hora a qué hora. `hasta` puede pasar de 1440. */
export type Tramo = Readonly<{ desde: Min; hasta: Min }>
export type Pregunta = 'ocasion' | 'alergias' | 'nota' | 'correo'

export type Ajustes = Readonly<{
  /** Lo que se le pide a cualquiera; las reglas se suman. */
  siempre: Trato
  reglas: readonly Regla[]
  /** A quien ya faltó. */
  siFalto: Readonly<{ desde: number; pide: 'nada' | 'reviso' | 'anticipo'; monto: Monto }>
  elige: ComoSeElige
  /** Mesas y secciones que no se dan en línea, por su id del mapa. */
  mesasFuera: readonly string[]
  zonasFuera: readonly string[]
  /** Los lugares que se dan en línea al mismo tiempo. Los demás son para quien llega. */
  enLinea: number
  maxPersonas: number
  /** De domingo a sábado. Sin tramos: ese día no abre. */
  semana: readonly (readonly Tramo[])[]
  cerrados: readonly Dia[]
  /** Cada cuántos minutos hay una hora que escoger. */
  cada: 15 | 30 | 60
  /** Cuánto dura una mesa, en minutos. */
  dura: Readonly<{ chica: Min; grande: Min; grandeDesde: number }>
  antes: Readonly<{ minimo: Min; maximoDias: number }>
  tolerancia: Min
  /** De fábrica cancelar no cuesta. Con `cobra`, se cancela gratis hasta esas horas antes: después se pierde el anticipo o se cobra la garantía. */
  cancela: Readonly<{ cobra: boolean; horas: number }>
  preguntas: readonly Pregunta[]
  textos: Readonly<{ titulo: string; bienvenida: string; gracias: string }>
  /** `null`: la misma cara que su portal. */
  cara: Guardado | null
  /** Días que se guardan los datos después de la visita. */
  guardaDias: number
}>

/** Con esto se abre o no. De fábrica, `apagada`. */
export type Publicacion = Readonly<{ estado: 'apagada' | 'publicada' | 'pausada'; enlace: string }>

// ─── Lo que ve cualquiera ───────────────────────────────────────────────────

export type MesaDelPlano = Readonly<{ id: string; nombre: string; zona: string; forma: 'redonda' | 'cuadrada' | 'larga' | 'banco'; sillas: number; x: number; y: number; w: number; h: number }>
export type ZonaDelPlano = Readonly<{ id: string; nombre: string; piso: string; barra: boolean; x0: number; y0: number; x1: number; y1: number }>
export type Plano = Readonly<{ pisos: readonly Readonly<{ id: string; nombre: string; alto: number }>[]; zonas: readonly ZonaDelPlano[]; mesas: readonly MesaDelPlano[] }>

export type Casa = Readonly<{
  /** `cerrada`: en pausa; dice cómo se llama y su teléfono, y quien ya tenía su reserva la sigue viendo. `no-existe`: también la que nunca se ha publicado. */
  estado: 'abierta' | 'cerrada' | 'no-existe' | /** Todavía no contesta. */ 'sin-red'
  negocio: Readonly<{ nombre: string; domicilio: string; telefono: string; horario: string; logo?: Readonly<{ claro: string; oscuro: string }> }>
  zona: string
  cara: Guardado
  textos: Ajustes['textos']
  preguntas: readonly Pregunta[]
  elige: ComoSeElige
  maxPersonas: number
  /** Primer y último día que se puede escoger. */
  desde: Dia
  hasta: Dia
  tolerancia: Min
  /** Hasta cuántas horas antes se cancela gratis. `null`: siempre es gratis. */
  cancelaHoras: number | null
  guardaDias: number
  /** Sólo si se escoge en el mapa. Sin nada de lo que pasa en las mesas. */
  plano: Plano | null
  /** Sólo si se escoge la zona. */
  zonas: readonly Readonly<{ id: string; nombre: string }>[]
  /** `false`: no hay quien mande un código ni un aviso. */
  comprueba?: boolean
}>

export type DiaLibre = Readonly<{ dia: Dia; hay: 'si' | 'lleno' | 'cerrado' }>
/** Lo que se va a pedir, ya con su total. Lo calcula quien contesta. */
export type Pide = Readonly<{ revisa: boolean; cobro: 'nada' | 'anticipo' | 'garantia'; total: Centavos; porque: 'siempre' | 'regla' | 'falto' }>
export type HoraLibre = Readonly<{ min: Min; hay: 'si' | 'pocas' | 'no'; pide: Pide }>
/** Libre u ocupada, y nada más. */
export type Lugares = Readonly<{ mesas: readonly Readonly<{ id: string; libre: boolean }>[]; zonas: readonly Readonly<{ id: string; libre: boolean }>[] }>

// ─── Apartar ────────────────────────────────────────────────────────────────

export type Lugar = Readonly<{ mesa: string }> | Readonly<{ zona: string }> | null
export type Respuestas = Readonly<Partial<Record<Pregunta, string>>>
export type Pedido = Readonly<{
  /** La clave de este intento: repetido, contesta lo mismo y no aparta otra. */
  intento: string
  personas: number
  dia: Dia
  min: Min
  lugar: Lugar
  nombre: string
  respuestas: Respuestas
}>
export type Estado = 'por-pagar' | 'por-contestar' | 'confirmada' | 'sentada' | 'no-llego' | 'cancelada' | 'rechazada' | 'vencida'

/** Cómo va su dinero con el proveedor: en su lugar, moviéndose, o que alguien lo vea. */
export type Dinero = 'bien' | 'en-camino' | 'por-revisar'

/** La reserva como la ve quien la hizo. */
export type Mia = Readonly<{
  /** Abre esta reserva: no se adivina y no se dice en la puerta. */
  llave: string
  /** Lo que se dice en la puerta. Solo, no abre nada. */
  folio: string
  estado: Estado
  personas: number
  dia: Dia
  min: Min
  /** Cuánto dura la mesa, en minutos. */
  dura: Min
  lugar: Readonly<{ zona: string; mesa?: string; mesaId?: string }> | null
  nombre: string
  pide: Pide
  pagado: Centavos
  /** Ya dejó su tarjeta en garantía. */
  garantizada: boolean
  /** Hasta cuándo se guarda la mesa si falta pagar o contestar (ms). */
  hasta: number | null
  /** Hasta cuándo se cancela gratis (ms). `null`: a cualquier hora. */
  cancelaHasta: number | null
  puede: Readonly<{ cambiar: boolean; cancelar: boolean; pagar: boolean }>
  /** Lo que ya se le devolvió, en centavos: hasta que el proveedor contesta que sí. */
  devuelto: Centavos
  dinero: Dinero
}>

export type PorqueNo =
  | 'cerrada' | 'datos' | 'dia-cerrado' | 'muy-pronto' | 'muy-lejos' | 'lleno' | 'ganada' | 'ocupada' | 'no-cabe'
  | 'telefono' | 'codigo-malo' | 'codigo-vencido' | 'sin-comprobar' | 'espera' | 'robot' | 'llama'
  | 'ya-tienes' | 'no-encontrada' | 'ya-no-se-puede' | 'pago' | 'sin-red' | 'fallo'
/** Una salida parecida, para no volver a empezar. */
export type Parecida = Readonly<{ dia: Dia; min: Min; lugar: Lugar; nombre: string }>
export type No = Readonly<{ ok: false; porque: PorqueNo; /** Segundos. */ espera?: number; /** Intentos que quedan. */ quedan?: number; parecidas?: readonly Parecida[] }>
export type R<T> = Readonly<{ ok: true } & T> | No

export type Envio = Readonly<{ envio: string; /** Los últimos dos números. */ a: string; vence: number; otroEn: number; /** Sólo en la demostración: aquí no sale ningún mensaje. */ ejemplo?: string }>
export type ConQue = 'tarjeta' | 'transferencia'

/** La página sólo conoce esto. */
export type Puerta = {
  casa: () => Casa
  alCambiar: (f: () => void) => () => void
  /** `mueve`: la llave de la reserva que se está cambiando; su propio lugar cuenta como libre. */
  dias: (p: { personas: number; mueve?: string }) => Promise<readonly DiaLibre[]>
  horas: (p: { personas: number; dia: Dia; mueve?: string }) => Promise<readonly HoraLibre[]>
  lugares: (p: { personas: number; dia: Dia; min: Min; mueve?: string }) => Promise<Lugares>
  /** El teléfono comprobado de este aparato, tapado. `null`: falta comprobarlo. */
  conocido: () => { a: string; nombre: string } | null
  olvidar: () => void
  /** Mientras no haya quien mande el código: el teléfono va escrito con la reserva. */
  escrito?: (telefono: string) => void
  /** Lo que se está preguntando no contesta; se vuelve a intentar solo. */
  caida?: () => boolean
  codigo: (p: { telefono: string; reto: string; intento: string }) => Promise<R<Envio>>
  comprobar: (p: { envio: string; codigo: string }) => Promise<R<{ a: string }>>
  apartar: (p: Pedido) => Promise<R<{ mia: Mia }>>
  mia: (llave: string) => Promise<Mia | null>
  /** Las vivas de este aparato. */
  mias: () => Promise<readonly Mia[]>
  /** Si lo que se está viendo es una reserva ya hecha: mientras, lo demás no hace falta. */
  enLaSuya?: (si: boolean) => void
  cambiar: (p: Pedido & { llave: string }) => Promise<R<{ mia: Mia }>>
  cancelar: (p: { llave: string; intento: string }) => Promise<R<{ mia: Mia }>>
  /** Contesta la dirección del proveedor de pago: la tarjeta se escribe allá, nunca aquí. */
  pagar: (p: { llave: string; con: ConQue; intento: string }) => Promise<R<{ url: string }>>
}

// ─── Lo que ve el restaurante ───────────────────────────────────────────────

export type DelLibro = Readonly<{
  id: string
  /** No llegó, y lo que dejó ya salió en un corte. */
  enCorte: boolean
  folio: string
  estado: Estado
  dia: Dia
  min: Min
  dura: Min
  personas: number
  nombre: string
  /** Completo, o sólo los últimos cuatro para quien atiende el piso. */
  telefono: string
  respuestas: Respuestas
  zona: string
  /** `null`: todavía sin mesa. */
  mesa: Readonly<{ id: string; nombre: string }> | null
  /** La escogió en el mapa: moverla se le avisa. */
  laEligio: boolean
  pide: Pide
  /** Lo que sigue aquí: lo que entra a su cuenta al sentarla y lo que se le devuelve si se cancela. */
  pagado: Centavos
  garantizada: boolean
  devuelto: Centavos
  dinero: Dinero
  /** Qué hay que arreglar cuando `dinero` es «por revisar», y de cuánto se trata. */
  revisa: Readonly<{ que: 'no-salio' | 'otro-monto' | 'nadie-contesto'; monto: Centavos }> | null
  hasta: number | null
  /** Cuántas veces ha faltado y cuántas ha venido, en este negocio. */
  faltas: number
  visitas: number
  creada: number
}>
