/** «Avisos y sonido»: de qué se avisa, a quién, y con qué suena el negocio. */

/** A quién se le puede avisar de cada cosa. `mesero`: el de esa mesa. `meseros`: todos los que están en turno. */
export const QUIENES_SE_ENTERAN = {
  llama: ['mesero', 'meseros', 'caja', 'nadie'],
  cuenta: ['mesero', 'meseros', 'caja', 'nadie'],
  lista: ['mesero', 'meseros', 'nadie'],
  comanda: ['cocina', 'nadie'],
  acaba: ['cocina', 'gerencia', 'duena', 'nadie'],
  corte: ['gerencia', 'duena', 'nadie'],
} as const;
export type Aviso = keyof typeof QUIENES_SE_ENTERAN;
export type SeEntera = (typeof QUIENES_SE_ENTERAN)[Aviso][number];
/** De éstos, si nadie va, también se le puede avisar a gerencia. */
export const AVISOS_QUE_SUBEN = ['llama', 'cuenta', 'lista'] as const satisfies readonly Aviso[];

export interface ReglaDeAviso {
  readonly a: SeEntera;
  /** Minutos sin que nadie vaya para que también le avise a gerencia. Cero: no sube. */
  readonly sube: number;
}

/** Con qué suena. Los nombres son de la pantalla: aquí sólo se guardan. */
export interface VozDelNegocio {
  readonly familia: string;
  /** Qué suena en un momento, elegido a mano: momento → sonido. Manda sobre la familia. */
  readonly aMano: Readonly<Record<string, string>>;
  /** Si también suena el teléfono de quien pide desde su mesa. */
  readonly portal: boolean;
}

export interface AvisosDelNegocio {
  readonly reglas: Readonly<Record<Aviso, ReglaDeAviso>>;
  readonly voz: VozDelNegocio;
  /** Si alguien del negocio ya eligió la voz. Si no, un aparato puede subir la que ya tenía. */
  readonly vozElegida: boolean;
}
