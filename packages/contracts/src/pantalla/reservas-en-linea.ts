import type { LogoEnPagina } from './imagenes.ts';
import type { AspectoDelPortal } from './portal-del-negocio.ts';
import type { MesaDelSalon, PisoDelSalon, ZonaDelSalon } from './salon.ts';

/**
 * Reservar en línea: lo que el negocio eligió, lo que ve quien reserva y el libro del restaurante.
 *
 * Dinero en centavos. La hora son minutos del día en que abre el negocio: pasada la medianoche sigue contando (1470 son
 * las 00:30 de esa noche), así nadie cae en el día equivocado.
 */

// ── Lo que el negocio eligió ────────────────────────────────────────────────

export interface MontoDeReserva {
  readonly por: 'reserva' | 'persona';
  readonly centavos: number;
}

/** Lo que se le pide a una reserva. `revisa`: antes contesta el restaurante. */
export type TratoDeReserva =
  | { readonly revisa: boolean; readonly cobro: 'nada' }
  | { readonly revisa: boolean; readonly cobro: 'anticipo' | 'garantia'; readonly monto: MontoDeReserva };

export type CuandoAplica =
  | { readonly tipo: 'personas'; readonly desde: number }
  /** 0 es domingo. */
  | { readonly tipo: 'dias'; readonly dias: readonly number[] }
  | { readonly tipo: 'fecha'; readonly dia: string }
  | { readonly tipo: 'hora'; readonly desde: number };

export interface ReglaDeReserva {
  readonly id: string;
  readonly cuando: CuandoAplica;
  readonly trato: TratoDeReserva;
}

/** De qué hora a qué hora. `hasta` puede pasar de 1440. */
export interface TramoAbierto {
  readonly desde: number;
  readonly hasta: number;
}

export const PREGUNTAS_DE_RESERVA = ['ocasion', 'alergias', 'nota', 'correo'] as const;
export type PreguntaDeReserva = (typeof PREGUNTAS_DE_RESERVA)[number];

export interface AjustesDeReservas {
  /** Lo que se le pide a cualquiera; las reglas se suman. */
  readonly siempre: TratoDeReserva;
  readonly reglas: readonly ReglaDeReserva[];
  /** A quien ya faltó. */
  readonly siFalto: { readonly desde: number; readonly pide: 'nada' | 'reviso' | 'anticipo'; readonly monto: MontoDeReserva };
  /** La mesa en el mapa, sólo la zona, o la pone el restaurante. */
  readonly elige: 'mapa' | 'zona' | 'asignan';
  readonly mesasFuera: readonly string[];
  readonly zonasFuera: readonly string[];
  /** Los lugares que se dan en línea al mismo tiempo. Los demás son para quien llega. */
  readonly enLinea: number;
  readonly maxPersonas: number;
  /** De domingo a sábado. Sin tramos: ese día no abre. */
  readonly semana: readonly (readonly TramoAbierto[])[];
  readonly cerrados: readonly string[];
  /** Cada cuántos minutos hay una hora que escoger. */
  readonly cada: 15 | 30 | 60;
  /** Cuánto dura una mesa, en minutos. */
  readonly dura: { readonly chica: number; readonly grande: number; readonly grandeDesde: number };
  readonly antes: { readonly minimo: number; readonly maximoDias: number };
  readonly tolerancia: number;
  /** Sin `cobra`, cancelar no cuesta. Con él, es gratis hasta esas horas antes. */
  readonly cancela: { readonly cobra: boolean; readonly horas: number };
  readonly preguntas: readonly PreguntaDeReserva[];
  readonly textos: { readonly titulo: string; readonly bienvenida: string; readonly gracias: string };
  /** Días que se guardan los datos de la persona después de la visita. */
  readonly guardaDias: number;
  /** Cómo se ve la página. Nulo: igual que su portal. */
  readonly cara: AspectoDelPortal['guardado'] | null;
}

// ── Lo que ve cualquiera ────────────────────────────────────────────────────

export interface MesaDelPlano {
  readonly id: string;
  readonly nombre: string;
  readonly zona: string;
  readonly forma: string;
  readonly sillas: number;
}

export interface PlanoDeReservas {
  readonly zonas: readonly { readonly id: string; readonly nombre: string; readonly pisoId: string | null }[];
  readonly mesas: readonly MesaDelPlano[];
}

/**
 * Dónde está cada mesa, para dibujar el mismo mapa del restaurante. De una que no se da en línea sólo va su hueco, y de ninguna lo
 * que pasa en ella.
 */
export interface MapaDeReservas {
  readonly pisos: readonly PisoDelSalon[];
  readonly zonas: readonly Pick<ZonaDelSalon, 'id' | 'nombre' | 'pisoId'>[];
  readonly mesas: readonly Pick<MesaDelSalon, 'id' | 'numero' | 'zonaId' | 'capacidad' | 'forma' | 'tamano' | 'x' | 'y' | 'acomodo'>[];
}

export interface DiaLibre {
  readonly dia: string;
  readonly hay: 'si' | 'lleno' | 'cerrado';
}

/** Lo que se va a pedir, ya con su total. Lo calcula el servidor. */
export interface PideDeReserva {
  readonly revisa: boolean;
  readonly cobro: 'nada' | 'anticipo' | 'garantia';
  readonly total: number;
  readonly porque: 'siempre' | 'regla' | 'falto';
}

export interface HoraLibre {
  readonly min: number;
  readonly hay: 'si' | 'pocas' | 'no';
  readonly pide: PideDeReserva;
}

/** Libre u ocupada, y nada más. */
export interface LugaresLibres {
  readonly mesas: readonly { readonly id: string; readonly libre: boolean }[];
  readonly zonas: readonly { readonly id: string; readonly libre: boolean }[];
}

export type LugarPedido = { readonly mesa: string } | { readonly zona: string } | null;

/** Una salida parecida, para no volver a empezar. */
export interface CitaParecida {
  readonly dia: string;
  readonly min: number;
  readonly lugar: LugarPedido;
  readonly nombre: string;
}

export type EstadoDeReserva =
  | 'por-pagar' | 'por-contestar' | 'confirmada' | 'sentada' | 'no-llego' | 'cancelada' | 'rechazada' | 'vencida';

/** Cómo va su dinero con el proveedor: en su lugar, moviéndose, o que alguien lo vea. */
export type DineroDeReserva = 'bien' | 'en-camino' | 'por-revisar';

/** Qué tiene que ver una persona y de cuánto se trata: el proveedor no pudo, llegó otro monto, o se venció con dinero dentro. */
export interface PorRevisarDeReserva {
  readonly que: 'no-salio' | 'otro-monto' | 'nadie-contesto';
  readonly monto: number;
}

/** Por qué no se da esa hora o esa mesa. */
export type PorqueNoHayLugar = 'dia-cerrado' | 'muy-pronto' | 'muy-lejos' | 'lleno' | 'ganada' | 'no-cabe';

/** Lo de siempre de la casa: con esto se dibuja la reserva que alguien ya tiene. */
type LaCasa = {
  readonly negocio: { readonly nombre: string; readonly domicilio: string; readonly contacto: string; readonly logo?: LogoEnPagina };
  readonly zona: string;
  readonly cara: AspectoDelPortal['guardado'];
  /** Si el teléfono se comprueba con un código. Si no, se manda escrito al apartar. */
  readonly comprueba: boolean;
} & Pick<AjustesDeReservas, 'textos' | 'maxPersonas' | 'tolerancia'>;

/** Cómo está la página de una sucursal. En `pausada` no se dice nada de lo que se puede apartar; la que nunca se publicó no existe. */
export type CasaDeReservas =
  | ({ readonly estado: 'pausada' } & LaCasa)
  | ({
      readonly estado: 'abierta';
      /** Primer y último día que se puede escoger. */
      readonly desde: string;
      readonly hasta: string;
      /** Hasta cuántas horas antes se cancela gratis. Nulo: a cualquier hora. */
      readonly cancelaHoras: number | null;
      /** Sólo si se escoge en el mapa: sin nada de lo que pasa en las mesas. */
      readonly plano: PlanoDeReservas | null;
      readonly mapa: MapaDeReservas | null;
      /** Sólo si se escoge la zona. */
      readonly zonas: readonly { readonly id: string; readonly nombre: string }[];
    } & LaCasa & Pick<AjustesDeReservas, 'preguntas' | 'elige' | 'guardaDias' | 'semana'>);

// ── Apartar ─────────────────────────────────────────────────────────────────

export type RespuestasDeReserva = Readonly<Partial<Record<PreguntaDeReserva, string>>>;

/** La reserva como la ve quien la hizo. Los instantes, en milisegundos. */
export interface MiReserva {
  /** La abre: no se adivina, y no se dice en la puerta. */
  readonly llave: string;
  /** Lo que se dice en la puerta. Solo, no abre nada. */
  readonly folio: string;
  readonly estado: EstadoDeReserva;
  readonly personas: number;
  readonly dia: string;
  readonly min: number;
  readonly dura: number;
  readonly lugar: { readonly zona: string; readonly mesa?: string; readonly mesaId?: string } | null;
  readonly nombre: string;
  readonly pide: PideDeReserva;
  readonly pagado: number;
  readonly garantizada: boolean;
  /** Hasta cuándo se guarda la mesa si falta pagar o contestar. */
  readonly hasta: number | null;
  /** Hasta cuándo se cancela gratis. Nulo: a cualquier hora. */
  readonly cancelaHasta: number | null;
  readonly puede: { readonly cambiar: boolean; readonly cancelar: boolean; readonly pagar: boolean };
  readonly devuelto: number;
  readonly dinero: DineroDeReserva;
}

// ── El libro del restaurante ────────────────────────────────────────────────

export interface ReservaDelLibro {
  readonly id: string;
  readonly folio: string;
  readonly estado: EstadoDeReserva;
  readonly dia: string;
  readonly min: number;
  readonly dura: number;
  readonly personas: number;
  readonly nombre: string;
  /** Completo para dueña, administración y gerencia; para los demás, los últimos cuatro. */
  readonly telefono: string;
  readonly respuestas: RespuestasDeReserva;
  readonly zona: string;
  /** Nula: todavía sin mesa. */
  readonly mesa: { readonly id: string; readonly nombre: string } | null;
  /** La escogió en el mapa: moverla se le avisa. */
  readonly laEligio: boolean;
  readonly pide: PideDeReserva;
  /** Lo que sigue aquí. Lo que ya se devolvió va aparte. */
  readonly pagado: number;
  readonly garantizada: boolean;
  readonly devuelto: number;
  readonly dinero: DineroDeReserva;
  /** Sólo cuando `dinero` es «por revisar». Nulo ahí: pagó, ya pasó su día y falta decir si llegó. */
  readonly revisa: PorRevisarDeReserva | null;
  /** Lo que dejó ya salió en un corte: no se puede decir que sí llegó. */
  readonly enCorte: boolean;
  readonly hasta: number | null;
  /** Cuántas veces ha faltado y cuántas ha venido, en este negocio. */
  readonly faltas: number;
  readonly visitas: number;
  readonly creada: number;
}

export interface LibroDeReservas {
  readonly estado: 'apagada' | 'publicada' | 'pausada';
  /** El día en que está abierto el negocio, y el que se pidió. */
  readonly hoy: string;
  readonly dia: string;
  /** Qué minuto del día es ahora, y lo que hace falta para saber quién va tarde y qué mesa sigue apartada a otra hora. */
  readonly min: number;
  readonly tolerancia: number;
  readonly dura: AjustesDeReservas['dura'];
  readonly reservas: readonly ReservaDelLibro[];
  /** Lo que espera respuesta, de cualquier día. */
  readonly porContestar: readonly ReservaDelLibro[];
  /** Las que tienen dinero que alguien tiene que ver, de cualquier día. */
  readonly porRevisar: readonly ReservaDelLibro[];
}

/** Un anticipo del que sobró algo, y que nadie ha dicho cómo quedó. */
export interface AnticipoPorResolver {
  /** De la reserva. */
  readonly id: string;
  readonly folio: string;
  readonly dia: string;
  /** Vacío si sus datos ya se borraron. */
  readonly nombre: string;
  readonly centavos: number;
  readonly usadoCentavos: number;
  readonly sobraCentavos: number;
  /** El folio del ticket. Nulo si se fueron sin pedir. */
  readonly cuenta: string | null;
  readonly desde: string;
}

/** Cuántas quedan en pie ese día. */
export interface DiaDelLibro {
  readonly dia: string;
  readonly reservas: number;
  readonly personas: number;
}

export interface AjustesDeReservasGuardados {
  readonly ajustes: AjustesDeReservas;
  /** 0: nunca se han guardado, son los de fábrica. */
  readonly version: number;
  readonly estado: LibroDeReservas['estado'];
  readonly enlace: string | null;
  /** La dirección completa que se le da a la gente. Nula si todavía no hay dónde abrirla. */
  readonly direccion: string | null;
  /** Si ya hay con quién cobrar los anticipos. */
  readonly cobra: boolean;
  /** Si ya hay quien mande el código con que se comprueba el teléfono. */
  readonly comprueba: boolean;
}

export interface TelefonoBloqueado {
  readonly bloqueo: string;
  /** Vacío si se bloqueó en otra sucursal, o si sus datos ya se borraron. */
  readonly quien: string;
  readonly desde: string;
}

/** Por qué no se hizo algo en el libro o en los ajustes. Va en `datos.porque`. */
export type PorqueNoReserva =
  | 'no-esta' | 'ya-no-se-puede' | 'otro-dia' | 'temprano' | 'sin-mesa' | 'ocupada' | 'mesas-juntas'
  | 'sin-direccion' | 'sin-pagina' | 'sin-mensajes' | 'sin-cobro';
