import type { VozDelNegocio } from './avisos.ts';
import type { GrupoEnPantalla } from './carta.ts';
import type { LogoEnPagina } from './imagenes.ts';
import type { AspectoDelPortal } from './portal-del-negocio.ts';

/**
 * El portal del comensal: lo que ve y manda el teléfono de un cliente. Es lo único que se contesta sin sesión, así
 * que aquí nunca va nada del equipo (sólo cómo se llama quien atiende), ni costos, ni lo de otra mesa.
 */

/** Lo que cabe. El servidor lo revisa: del teléfono no se cree nada. */
export const TOPES_DEL_PORTAL = {
  /** Renglones que se juntan a la vez, en toda la mesa. */
  renglones: 60,
  /** En toda la visita, también lo ya pedido. */
  renglonesDeLaVisita: 240,
  /** Lo que hace un teléfono en toda su visita. */
  gestos: 600,
  telefonos: 20,
  cantidad: 20,
  /** Letras. Lo que sobra se corta. */
  nota: 90,
  alergia: 60,
  nombre: 40,
  comentario: 500,
  intento: 64,
  /** Un millón de pesos. Además, nunca más de lo que suma la cuenta. */
  propinaCentavos: 100_000_000,
} as const;

/** Qué se puede hacer desde el teléfono. */
export interface AjustesDelPortal {
  readonly encendido: boolean;
  /** Con el teléfono se pide, o sólo se ve la carta. */
  readonly pide: boolean;
  readonly llamar: boolean;
  readonly cuenta: boolean;
  /** Sale de «Ventas y cobro»: si allá está apagada o es sólo de la caja, aquí no se elige. */
  readonly propina: boolean;
  /** Los de «Ventas y cobro». */
  readonly porcentajes: readonly number[];
  /**
   * Quién suelta el pedido a la cocina. Con `mesa`, el mesero confirma de todos modos lo primero que pide cada teléfono, lo de
   * una mesa sin abrir o con descuento, y lo que sea mucho de una vez: esa ronda se queda en `enviando`.
   */
  readonly confirma: 'mesero' | 'mesa';
}

export type PropinaDelPortal =
  | { readonly modo: 'pct'; readonly valor: number }
  /** En centavos. */
  | { readonly modo: 'monto'; readonly valor: number };

/** De cada grupo, los ids de lo elegido. */
export type OpcionesDelPortal = Readonly<Record<string, readonly string[]>>;

/** Por qué no se pudo. */
export type NoDelPortal =
  /** No se entiende lo que mandó. */
  | 'datos'
  | 'no-existe'
  | 'agotado'
  | 'lleno'
  | 'mesa-llena'
  | 'no-es-tuyo'
  | 'ya-salio'
  | 'vacio'
  /** Algo subió de precio desde lo que vio: no salió nada, y en `lineas` ya va el de ahora. */
  | 'subio'
  /** Pide la cuenta y falta que el mesero vea o mande algo de lo que pidieron. */
  | 'sin-confirmar'
  /** Esa clave ya se usó para otra cosa. */
  | 'clave-usada'
  | 'pagada'
  | 'no-se-puede';

export interface PersonaDelPortal {
  readonly id: string;
  /** Por orden de llegada, desde 1. De aquí sale su color. */
  readonly numero: number;
  /** «Teléfono 4» si no puso el suyo. */
  readonly nombre: string;
  /** -1: ya no quedaban sillas. */
  readonly silla: number;
}

export interface LineaDelPortal {
  readonly id: string;
  /** Quién la pidió. */
  readonly de: string;
  readonly platillo: string;
  readonly nombre: string;
  readonly cantidad: number;
  readonly opciones: OpcionesDelPortal;
  readonly nota: string | null;
  /** Una pieza con sus extras, en centavos. Mientras se junta, el de ahora. */
  readonly precio: number;
  /** El que vio al sumarla, si ya cambió. */
  readonly antes: number | null;
  /** Con qué pedido salió. Nula: se está juntando. */
  readonly ronda: string | null;
  /** Ya no hay: no sale con lo demás. */
  readonly acabo: boolean;
  /** Se pidió con la cuenta ya pedida: no está en ella, ni suma, hasta que el mesero lo acepte. */
  readonly aparte: boolean;
}

/**
 * `enviando`: el mesero lo tiene y no lo ha confirmado. `recibido`: ya está en la cocina. `encurso`: lo están
 * preparando. `listo`: ya salió todo.
 */
export type FaseDelPedido = 'enviando' | 'recibido' | 'encurso' | 'listo';

/** Algo que hizo la mesa. Los instantes van en milisegundos. Si está aquí, el punto de venta ya lo tiene. */
interface Avisado {
  readonly pidio: number;
  readonly llego: true;
}

export interface RondaDelPortal extends Avisado {
  readonly id: string;
  readonly fase: FaseDelPedido;
  /** Los renglones que la cocina ya terminó. */
  readonly hechas: readonly string[];
}

/** Lo último que cambió del lado del restaurante. Se borra al sumar o pedir. */
export interface LoQueCambio {
  /**
   * `vacio`: el mesero quitó todo. `cambio`: lo corrigió. `acabo`: algo se agotó cuando ya iba en camino.
   * `sin-confirmar`: nadie lo confirmó en 15 minutos.
   */
  readonly que: 'vacio' | 'cambio' | 'acabo' | 'sin-confirmar' | 'mudada' | 'juntas';
  /** De `acabo`: cuáles. */
  readonly platillos?: readonly string[];
  readonly cuando: number;
}

/** Lo que cambia seguido. Se pregunta con la `version` que ya se tiene: si es la misma, no se manda otra vez. */
export interface MesaDelComensal {
  readonly version: number;
  /** `cerrada`: la cuenta de este teléfono ya no sigue, o él ya no está en ella: que lea otra vez el código. */
  readonly parada: 'apagado' | 'codigo-viejo' | 'pagada' | 'cerrada' | null;
  /** Ya pagaron y a este teléfono le toca decir cómo estuvo. */
  readonly toca: 'calificar' | 'gracias' | null;
  readonly mesa: {
    /** Vacío si este teléfono ya no es de ninguna. */
    readonly nombre: string;
    readonly sillas: number;
    /** Cómo se llama quien atiende, sin apellidos. Vacío si nadie la ha tomado. */
    readonly mesero: string;
    readonly abierta: boolean;
  };
  /** Nulo si este teléfono no está sentado: entonces todo lo demás va vacío. */
  readonly yo: string | null;
  /** Sin alergias ni calificaciones. */
  readonly gente: readonly PersonaDelPortal[];
  readonly miAlergia: string;
  /** Algo suyo ya salió a la cocina sin ella. */
  readonly sinAlergia: boolean;
  readonly lineas: readonly LineaDelPortal[];
  readonly rondas: readonly RondaDelPortal[];
  readonly llama: Avisado | null;
  /** Pidieron la cuenta, y la propina que eligieron. */
  readonly cuenta: (Avisado & { readonly propina: PropinaDelPortal | null }) | null;
  /** Lo demás de la cuenta, que no pidió nadie de `gente`: con importe, sin decir de quién. */
  readonly delMesero: readonly {
    readonly nombre: string;
    readonly cantidad: number;
    readonly importe: number;
  }[];
  /** Descuentos y cortesías juntos, en centavos. */
  readonly rebaja: number;
  /** El IVA que se suma a los precios, en puntos base. Cero si está apagado o ya va incluido. */
  readonly ivaAparte: number;
  /** Lo que ya se pagó, sin propina. */
  readonly pagado: number;
  /** Lo que falta de la propina, en centavos. Nulo: nadie ha pagado y manda la que elijan. */
  readonly dejan: number | null;
  readonly dice: LoQueCambio | null;
}

/** Lo que contestan `sentarse` y `gesto-del-comensal`: si se pudo, y la mesa como quedó. */
export interface RespuestaDelPortal {
  readonly no: NoDelPortal | null;
  readonly mesa: MesaDelComensal;
}

/** Lo que contestan `mesa-del-comensal` y `carta-del-comensal`. */
export type SiCambio<T extends { readonly version: number }> = { readonly igual: true } | T;

/** Lo que pide `mesa-del-comensal`. */
export interface ConsultaDeLaMesa {
  readonly version?: number;
  /** De paso, si cambió la carta: la versión que ya se tiene, o nulo si ninguna. Sin esto no se busca. */
  readonly carta?: number | null;
  /** La `vista` de la carta que ya tiene: si no es la de ahora, la carta viene en la misma respuesta aunque no se pida. */
  readonly vista?: number;
}
export type RespuestaDeLaMesa = SiCambio<MesaDelComensal> & {
  /** La hora del servidor cuando llegó la pregunta: con ella, todos los aparatos preguntan en el mismo momento. */
  readonly ahora: string;
  /** Sólo si se preguntó por ella, o si cambió cómo se ve el portal. */
  readonly carta?: SiCambio<CartaDelComensal>;
};

export interface PlatilloDelPortal {
  readonly id: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly precio: number;
  readonly agotado: boolean;
  /** La dirección de su foto. */
  readonly foto: string | null;
  readonly grupos: readonly GrupoEnPantalla[];
}

/** Lo que casi no cambia. */
export interface CartaDelComensal extends AspectoDelPortal {
  readonly version: number;
  /** La versión de cómo se ve y qué se puede, sin los platillos: la mesa ya la sabe, y con ella avisa enseguida. */
  readonly vista: number;
  readonly negocio: { readonly nombre: string; readonly lugar: string; readonly logo?: LogoEnPagina };
  readonly puede: AjustesDelPortal;
  /** Con qué suena el teléfono. Nulo: callado. */
  readonly suena: Pick<VozDelNegocio, 'familia' | 'aMano'> | null;
  readonly secciones: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly platillos: readonly PlatilloDelPortal[];
  }[];
}
